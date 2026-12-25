import { describe, expect, it } from 'vitest';
import type IORedis from 'ioredis';
import {
  BULLMQ_COMPLETED_RETENTION,
  BULLMQ_EVENTS_MAX_LEN,
  BULLMQ_FAILED_RETENTION,
  buildQueueOptions,
  buildSchedulerJobOptions,
  buildWorkerRetentionOptions,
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
});
