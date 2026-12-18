import { describe, expect, it } from 'vitest';
import {
  buildQuery,
  hasProviderQueryParams,
  matchesBandwidthMin,
  matchesDiskType,
  parseCpuCores,
  planJunkRank,
} from './query';

describe('providers query helpers', () => {
  it('omits default values when building query strings', () => {
    expect(buildQuery({ p: 'all', sort: 'price_asc', page: '1' })).toBe('');
    expect(buildQuery({ p: 'bandwagonhost', stock: 'in', page: '2' })).toBe(
      '?p=bandwagonhost&stock=in&page=2',
    );
    expect(buildQuery({ q: 'all' })).toBe('?q=all');
  });

  it('detects filtered provider query params for noindex metadata', () => {
    expect(hasProviderQueryParams({})).toBe(false);
    expect(hasProviderQueryParams({ page: '1', stock: 'all' })).toBe(false);
    expect(hasProviderQueryParams({ page: '2' })).toBe(true);
    expect(hasProviderQueryParams({ stock: 'in' })).toBe(true);
  });

  it('matches disk types, CPU cores, unmetered bandwidth, and junk rows', () => {
    expect(matchesDiskType('NVMe SSD', 'ssd')).toBe(true);
    expect(matchesDiskType('NVMe', 'nvme')).toBe(true);
    expect(matchesDiskType('HDD', 'ssd')).toBe(false);
    expect(parseCpuCores('2 vCPU')).toBe(2);
    expect(matchesBandwidthMin(0, 'Unmetered', 100)).toBe(true);
    expect(matchesBandwidthMin(2, null, 5)).toBe(false);
    expect(planJunkRank({ priceCents: 0, ramMb: 1024, storageGb: 20, cpu: '1 vCPU' })).toBe(1);
    expect(planJunkRank({ priceCents: 500, ramMb: 1024, storageGb: 20, cpu: '1 vCPU' })).toBe(0);
  });
});
