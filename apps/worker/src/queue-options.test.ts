import { describe, expect, it, vi } from 'vitest';
import type IORedis from 'ioredis';
import {
  BULLMQ_CLEAN_BATCH_LIMIT,
  BULLMQ_COMPLETED_RETENTION,
  BULLMQ_EVENTS_MAX_LEN,
  BULLMQ_FAILED_RETENTION,
  buildQueueOptions,
  buildSchedulerJobOptions,
  buildWorkerRetentionOptions,
  pruneQueueHistory,
  type PrunableQueue,
} from './queue-options.js';

describe('BullMQ queue retention options', () => {
  it('caps completed/failed job history and event streams on QueueOptions', () => {
    const fakeConnection = {} as IORedis;
    const opts = buildQueueOptions(fakeConnection);

    expect(opts.connection).toBe(fakeConnection);
    expect(opts.defaultJobOptions?.removeOnComplete).toEqual(BULLMQ_COMPLETED_RETENTION);
    expect(opts.defaultJobOptions?.removeOnFail).toEqual(BULLMQ_FAILED_RETENTION);
    expect(opts.streams?.events?.maxLen).toBe(BULLMQ_EVENTS_MAX_LEN);
    expect(BULLMQ_COMPLETED_RETENTION.count).toBeGreaterThan(0);
    expect(BULLMQ_FAILED_RETENTION.count).toBeGreaterThan(0);
  });

  it('includes bounded retention and exponential backoff on scheduler job options', () => {
    const opts = buildSchedulerJobOptions(5_000);

    expect(opts.attempts).toBe(3);
    expect(opts.backoff).toEqual({ type: 'exponential', delay: 5_000 });
    expect(opts.removeOnComplete).toEqual(BULLMQ_COMPLETED_RETENTION);
    expect(opts.removeOnFail).toEqual(BULLMQ_FAILED_RETENTION);
  });

  it('applies bounded retention on Worker options', () => {
    const opts = buildWorkerRetentionOptions();

    expect(opts.removeOnComplete).toEqual(BULLMQ_COMPLETED_RETENTION);
    expect(opts.removeOnFail).toEqual(BULLMQ_FAILED_RETENTION);
  });

  it('prunes expired completed/failed jobs in batches and trims event streams', async () => {
    let completedCall = 0;
    const clean = vi.fn(async (_grace: number, _limit: number, type?: 'completed' | 'failed') => {
      if (type === 'completed') {
        completedCall += 1;
        return completedCall === 1
          ? Array.from({ length: BULLMQ_CLEAN_BATCH_LIMIT }, (_, i) => `c-${i}`)
          : ['c-last-1', 'c-last-2'];
      }
      return ['f-1'];
    });
    const trimEvents = vi.fn(async () => 42);
    const fakeQueue: PrunableQueue = {
      name: 'stock-check',
      clean,
      trimEvents,
    };

    const result = await pruneQueueHistory(fakeQueue);

    expect(result).toEqual({
      queue: 'stock-check',
      completedRemoved: BULLMQ_CLEAN_BATCH_LIMIT + 2,
      failedRemoved: 1,
      eventsTrimmed: 42,
    });
    expect(clean).toHaveBeenCalledWith(
      BULLMQ_COMPLETED_RETENTION.age * 1_000,
      BULLMQ_CLEAN_BATCH_LIMIT,
      'completed',
    );
    expect(clean).toHaveBeenCalledWith(
      BULLMQ_FAILED_RETENTION.age * 1_000,
      BULLMQ_CLEAN_BATCH_LIMIT,
      'failed',
    );
    expect(trimEvents).toHaveBeenCalledWith(BULLMQ_EVENTS_MAX_LEN);
  });
});
