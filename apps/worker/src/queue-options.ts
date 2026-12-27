import type { JobsOptions, KeepJobs, QueueOptions, WorkerOptions } from 'bullmq';
import type IORedis from 'ioredis';

export const BULLMQ_COMPLETED_RETENTION = {
  count: 500,
  age: 24 * 60 * 60,
} satisfies KeepJobs;

export const BULLMQ_FAILED_RETENTION = {
  count: 500,
  age: 7 * 24 * 60 * 60,
} satisfies KeepJobs;

export const BULLMQ_EVENTS_MAX_LEN = 1_000;
export const BULLMQ_CLEAN_BATCH_LIMIT = 1_000;
export const BULLMQ_CLEAN_MAX_BATCHES = 20;

export interface PrunableQueue {
  readonly name: string;
  clean(grace: number, limit: number, type?: 'completed' | 'failed'): Promise<string[]>;
  trimEvents(maxLength: number): Promise<number>;
}

export interface QueuePruneResult {
  queue: string;
  completedRemoved: number;
  failedRemoved: number;
  eventsTrimmed: number;
}

export function buildQueueOptions(connection: IORedis): QueueOptions {
  return {
    connection,
    defaultJobOptions: {
      removeOnComplete: BULLMQ_COMPLETED_RETENTION,
      removeOnFail: BULLMQ_FAILED_RETENTION,
    },
    streams: {
      events: {
        maxLen: BULLMQ_EVENTS_MAX_LEN,
      },
    },
  };
}

export function buildSchedulerJobOptions(backoffDelayMs: number): JobsOptions {
  return {
    attempts: 3,
    backoff: { type: 'exponential', delay: backoffDelayMs },
    removeOnComplete: BULLMQ_COMPLETED_RETENTION,
    removeOnFail: BULLMQ_FAILED_RETENTION,
  };
}

export function buildWorkerRetentionOptions(): Pick<
  WorkerOptions,
  'removeOnComplete' | 'removeOnFail'
> {
  return {
    removeOnComplete: BULLMQ_COMPLETED_RETENTION,
    removeOnFail: BULLMQ_FAILED_RETENTION,
  };
}

async function cleanQueueState(
  queue: PrunableQueue,
  graceMs: number,
  type: 'completed' | 'failed',
): Promise<number> {
  let totalRemoved = 0;
  for (let batch = 0; batch < BULLMQ_CLEAN_MAX_BATCHES; batch++) {
    const removed = await queue.clean(graceMs, BULLMQ_CLEAN_BATCH_LIMIT, type);
    totalRemoved += removed.length;
    if (removed.length < BULLMQ_CLEAN_BATCH_LIMIT) {
      break;
    }
  }
  return totalRemoved;
}

export async function pruneQueueHistory(queue: PrunableQueue): Promise<QueuePruneResult> {
  const completedGraceMs = BULLMQ_COMPLETED_RETENTION.age * 1_000;
  const failedGraceMs = BULLMQ_FAILED_RETENTION.age * 1_000;

  const [completedRemoved, failedRemoved, eventsTrimmed] = await Promise.all([
    cleanQueueState(queue, completedGraceMs, 'completed'),
    cleanQueueState(queue, failedGraceMs, 'failed'),
    queue.trimEvents(BULLMQ_EVENTS_MAX_LEN),
  ]);

  return {
    queue: queue.name,
    completedRemoved,
    failedRemoved,
    eventsTrimmed,
  };
}
