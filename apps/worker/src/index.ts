import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import pino from 'pino';
import { registry } from '@vpsknow/providers';
import {
  ADAPTER_DEGRADED_THRESHOLD,
  ADAPTER_PAUSED_THRESHOLD,
  withJitter,
} from '@vpsknow/shared';
import { prisma } from '@vpsknow/database';
import {
  formatProviderFailureAlert,
  formatProviderRecoveryAlert,
  isProviderPaused,
  recordProviderFailure,
  recordProviderSuccess,
} from './provider-health.js';
import { discoverOffers } from './offers-engine.js';
import { discoverVmissTgSignals } from './vmiss-tg-engine.js';
import { processStockResults } from './stock-engine.js';
import { publishDailyStockDigest } from './daily-digest.js';
import { runDataRetention } from './maintenance.js';
import { startHealthServer, type HealthCheckResult } from './health.js';
import { PROVIDER_INTERVALS, isMonitoredProvider } from './provider-schedule.js';
import {
  buildQueueOptions,
  buildSchedulerJobOptions,
  buildWorkerRetentionOptions,
  pruneQueueHistory,
} from './queue-options.js';

const logger = pino({ level: process.env.LOG_LEVEL || 'info' });

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const connection = new IORedis(REDIS_URL, { maxRetriesPerRequest: null });

const QUEUE_NAME = 'stock-check';
const OFFER_QUEUE_NAME = 'offer-discovery';
const MAINTENANCE_QUEUE_NAME = 'maintenance';
const HEALTH_PORT = Number.parseInt(process.env.HEALTH_PORT || '3001', 10);

async function bootstrap(): Promise<void> {
  logger.info('VPSKnow Stock Worker starting...');

  const queueOptions = buildQueueOptions(connection);
  const workerRetention = buildWorkerRetentionOptions();

  const queue = new Queue(QUEUE_NAME, queueOptions);
  const offerQueue = new Queue(OFFER_QUEUE_NAME, queueOptions);
  const maintenanceQueue = new Queue(MAINTENANCE_QUEUE_NAME, queueOptions);

  const allQueues = [queue, offerQueue, maintenanceQueue] as const;
  const pruneAllQueues = async (phase: 'startup' | 'maintenance'): Promise<void> => {
    for (const targetQueue of allQueues) {
      try {
        const result = await pruneQueueHistory(targetQueue);
        if (result.completedRemoved > 0 || result.failedRemoved > 0 || result.eventsTrimmed > 0) {
          logger.info({ phase, ...result }, 'Pruned historical BullMQ queue entries');
        }
      } catch (err) {
        logger.warn({ phase, queue: targetQueue.name, err }, 'Failed to prune BullMQ queue history');
      }
    }
  };

  await pruneAllQueues('startup');

  await maintenanceQueue.upsertJobScheduler(
    'delete-expired-stock-checks',
    { every: 24 * 60 * 60 * 1_000 },
    {
      name: 'delete-expired-stock-checks',
      data: {},
      opts: buildSchedulerJobOptions(30_000),
    },
  );

  // Daily channel digest disabled — restock alerts already cover the value.
  // Remove any leftover BullMQ scheduler so production stops after redeploy.
  const removedDailyDigest = await maintenanceQueue.removeJobScheduler('daily-stock-digest');
  if (removedDailyDigest) {
    logger.info('Removed daily-stock-digest scheduler');
  }

  await offerQueue.removeJobScheduler('discover-lowendtalk-offers');
  await offerQueue.upsertJobScheduler(
    'discover-vmiss-tg',
    { every: Math.round(withJitter(90_000)) },
    {
      name: 'discover-vmiss-tg',
      data: {},
      opts: buildSchedulerJobOptions(5_000),
    },
  );

  await offerQueue.upsertJobScheduler(
    'discover-new-offers',
    { every: Math.round(withJitter(150_000)) },
    {
      name: 'discover-new-offers',
      data: {},
      opts: buildSchedulerJobOptions(5_000),
    },
  );

  for (const [slug] of registry) {
    if (!isMonitoredProvider(slug)) {
      const removed = await queue.removeJobScheduler(`check-${slug}`);
      if (removed) {
        logger.info({ provider: slug }, 'Removed out-of-scope provider scheduler');
      }
    }
  }

  for (const [slug, interval] of Object.entries(PROVIDER_INTERVALS)) {
    if (!registry.has(slug)) {
      throw new Error(`Approved provider adapter is not registered: ${slug}`);
    }

    const jittered = Math.round(withJitter(interval));

    await queue.upsertJobScheduler(
      `check-${slug}`,
      { every: jittered },
      {
        name: `check-${slug}`,
        data: { provider: slug },
        opts: buildSchedulerJobOptions(5_000),
      },
    );

    logger.info({ provider: slug, intervalMs: jittered }, 'Registered job scheduler');
  }

  const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
      const { provider } = job.data as { provider: string };
      if (!isMonitoredProvider(provider)) {
        logger.warn({ provider }, 'Provider is outside the monitoring allowlist, skipping');
        return;
      }

      const adapter = registry.get(provider);
      if (!adapter) {
        logger.warn({ provider }, 'Unknown provider, skipping');
        return;
      }

      const providerConfig = await prisma.provider.findUnique({
        where: { slug: provider },
        select: { isActive: true },
      });
      if (!providerConfig?.isActive) {
        logger.info({ provider }, 'Provider monitoring is disabled');
        return;
      }

      if (await isProviderPaused(connection, provider)) {
        logger.warn({ provider }, 'Provider is paused after repeated failures');
        return;
      }

      // Enforce max 1 concurrent check per provider domain across retries/overlaps.
      const lockKey = `provider-lock:${provider}`;
      const lockToken = `${process.pid}-${job.id ?? Date.now()}-${Math.random().toString(36).slice(2)}`;
      const lockAcquired = await connection.set(lockKey, lockToken, 'EX', 180, 'NX');
      if (!lockAcquired) {
        logger.debug({ provider }, 'Provider check already in progress, skipping overlap');
        return;
      }

      const startTime = Date.now();
      try {
        let results;
        try {
          results = await adapter.check();
        } catch (err) {
          const duration = Date.now() - startTime;
          const failureState = await recordProviderFailure(connection, provider);

          logger.error(
            { provider, durationMs: duration, failures: failureState.failures, err },
            'Stock check failed',
          );

          if (failureState.degraded && failureState.failures === ADAPTER_DEGRADED_THRESHOLD) {
            logger.warn({ provider }, 'Provider marked degraded after repeated failures');
          }

          if (failureState.paused && failureState.failures === ADAPTER_PAUSED_THRESHOLD) {
            logger.error(
              {
                provider,
                failures: failureState.failures,
                durationMs: duration,
                alert: formatProviderFailureAlert(provider, failureState, duration, err),
              },
              'Provider paused after repeated failures (Telegram alert suppressed)',
            );
          }

          throw err;
        }

        const duration = Date.now() - startTime;
        const previousFailures = await recordProviderSuccess(connection, provider);
        if (adapter.warnings?.length) {
          logger.warn(
            { provider, warnings: adapter.warnings },
            'Provider check completed with partial failures',
          );
        }

        // Adapter recovery/pause alerts stay in logs only — not Telegram.
        if (previousFailures >= ADAPTER_DEGRADED_THRESHOLD) {
          logger.info(
            { provider, previousFailures, alert: formatProviderRecoveryAlert(provider, previousFailures) },
            'Provider adapter recovered after repeated failures',
          );
        }

        // Keep DB/notification persistence outside the adapter failure catch so DB blips
        // do not trip provider circuit breakers.
        const summary = await processStockResults(provider, results, logger);

        logger.info(
          {
            provider,
            durationMs: duration,
            productsChecked: summary.checked,
            restocked: summary.restocked,
            soldOut: summary.soldOut,
            errors: summary.errors,
          },
          'Stock check complete',
        );
      } finally {
        const currentToken = await connection.get(lockKey).catch(() => null);
        if (currentToken === lockToken) {
          await connection.del(lockKey).catch(() => undefined);
        }
      }
    },
    {
      connection,
      ...workerRetention,
      concurrency: 3,
      limiter: { max: 3, duration: 5_000 },
    },
  );

  const offerWorker = new Worker(
    OFFER_QUEUE_NAME,
    async (job) => {
      if (job.name === 'discover-vmiss-tg') {
        const summary = await discoverVmissTgSignals(connection, logger);
        logger.info(summary, 'VMISS TG signal discovery complete');
        return;
      }
      const summary = await discoverOffers(connection);
      logger.info(summary, 'Multi-source offer discovery complete');
    },
    { connection, ...workerRetention, concurrency: 1 },
  );

  const maintenanceWorker = new Worker(
    MAINTENANCE_QUEUE_NAME,
    async (job) => {
      if (job.name === 'daily-stock-digest') {
        const summary = await publishDailyStockDigest(logger);
        logger.info(summary, 'Daily stock digest complete');
        return;
      }

      const summary = await runDataRetention();
      logger.info(summary, 'Data retention complete');
      await pruneAllQueues('maintenance');
    },
    { connection, ...workerRetention, concurrency: 1 },
  );

  const healthServer = await startHealthServer({
    port: HEALTH_PORT,
    check: async (): Promise<HealthCheckResult> => {
      const dependencies: HealthCheckResult['dependencies'] = {
        database: 'healthy',
        redis: 'healthy',
      };

      try {
        await prisma.$queryRaw`SELECT 1`;
      } catch {
        dependencies.database = 'unhealthy';
      }

      try {
        await connection.ping();
      } catch {
        dependencies.redis = 'unhealthy';
      }

      return {
        status: Object.values(dependencies).every((status) => status === 'healthy')
          ? 'healthy'
          : 'unhealthy',
        dependencies,
      };
    },
  });

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, 'Job failed');
  });
  offerWorker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, 'Offer discovery job failed');
  });
  maintenanceWorker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, 'Maintenance job failed');
  });

  let shuttingDown = false;
  const shutdown = async (): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('Shutting down worker...');
    await worker.close();
    await offerWorker.close();
    await maintenanceWorker.close();
    await new Promise<void>((resolve, reject) => {
      healthServer.close((error) => (error ? reject(error) : resolve()));
    });
    await queue.close();
    await offerQueue.close();
    await maintenanceQueue.close();
    await connection.quit();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  logger.info('Worker is running. Waiting for jobs...');
}

bootstrap().catch((err: unknown) => {
  logger.fatal({ err }, 'Worker failed to start');
  process.exit(1);
});

