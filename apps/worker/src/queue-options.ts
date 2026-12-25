import type { JobsOptions, KeepJobs, QueueOptions, WorkerOptions } from 'bullmq';
import type IORedis from 'ioredis';

export const BULLMQ_COMPLETED_RETENTION: KeepJobs = {
  count: 500,
  age: 24 * 60 * 60,
};

export const BULLMQ_FAILED_RETENTION: KeepJobs = {
  count: 500,
  age: 7 * 24 * 60 * 60,
};

export const BULLMQ_EVENTS_MAX_LEN = 1_000;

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
