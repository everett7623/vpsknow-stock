import { describe, expect, it } from 'vitest';
import { ACTIVE_PROVIDER_SLUGS } from '@vpsknow/shared';
import { registry } from '@vpsknow/providers';
import { PROVIDER_INTERVALS, isMonitoredProvider } from './provider-schedule.js';

describe('provider scheduling allowlist', () => {
  it('schedules approved providers that have implemented adapters', () => {
    expect(Object.keys(PROVIDER_INTERVALS).sort()).toEqual([...ACTIVE_PROVIDER_SLUGS].sort());
    expect(Object.keys(PROVIDER_INTERVALS).every((slug) => registry.has(slug))).toBe(true);
  });

  it('rejects inactive or deferred providers outside MONITORED_PROVIDERS', () => {
    expect(isMonitoredProvider('evoxt')).toBe(true);
    expect(isMonitoredProvider('liteserver')).toBe(true);
    expect(isMonitoredProvider('rfchost')).toBe(true);
    expect(isMonitoredProvider('hostdare')).toBe(true);
    expect(isMonitoredProvider('akkocloud')).toBe(true);
    expect(isMonitoredProvider('juhost')).toBe(true);
    expect(isMonitoredProvider('digitalvirt')).toBe(true);
    expect(isMonitoredProvider('tudcloud')).toBe(true);
    expect(isMonitoredProvider('orangevps')).toBe(true);
    expect(isMonitoredProvider('alphavps')).toBe(false);
    expect(isMonitoredProvider('kuroit')).toBe(false);
    expect(isMonitoredProvider('alwyzon')).toBe(false);
    expect(isMonitoredProvider('clouvider')).toBe(false);
    expect(isMonitoredProvider('onidel')).toBe(false);
    expect(isMonitoredProvider('hncloud')).toBe(false);
    expect(isMonitoredProvider('vmrack')).toBe(false);
    expect(isMonitoredProvider('servarica')).toBe(false);
    expect(isMonitoredProvider('webhorizon')).toBe(false);
    expect(isMonitoredProvider('crunchbits')).toBe(false);
    expect(isMonitoredProvider('gullos')).toBe(false);
    expect(isMonitoredProvider('tierhive')).toBe(false);
    expect(isMonitoredProvider('zgocloud')).toBe(false);
    expect(isMonitoredProvider('solidvps')).toBe(false);
    expect(isMonitoredProvider('highendnetwork')).toBe(false);
  });
});
