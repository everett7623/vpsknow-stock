import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { SolidVpsAdapter } from '../solidvps.js';

function fixture(name: string): string {
  return readFileSync(join(__dirname, 'fixtures', name), 'utf8');
}

const category = {
  slug: 'kvm-budget-linux',
  location: 'Multiple Locations',
  category: 'vps' as const,
  url: 'https://my.solidvps.com/store/kvm-budget-linux',
};

describe('SolidVpsAdapter', () => {
  it('uses the card quantity as the stock state and the location feature as the place', () => {
    const results = new SolidVpsAdapter().parse(fixture('solidvps.html'), category);

    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      provider: 'solidvps',
      productId: 'solidvps-351',
      planName: 'SBudgetSSD-4GB-US',
      location: 'Lenoir-NC',
      cpu: '2 vCPUs',
      ramMb: 4096,
      storageGb: 40,
      storageType: 'SSD',
      bandwidthTb: 2,
      price: 4000,
      currency: 'USD',
      billingCycle: 'annually',
      inStock: false,
      orderUrl: 'https://my.solidvps.com/store/kvm-budget-linux/usa-kvm-4g',
      raw: { available: 0 },
    });
    expect(results[1]).toMatchObject({
      productId: 'solidvps-1131',
      planName: 'EPYC-2GB-Buffalo',
      location: 'Buffalo-NY',
      storageType: 'NVMe',
      ipv6: true,
      inStock: true,
      raw: { available: 4 },
      orderUrl: 'https://my.solidvps.com/store/epyc-cloud-vps/epyc-2gb-buffalo',
    });
  });

  it('checks the standing SolidVPS catalogs', async () => {
    const fetchHtml = vi.fn(async (_provider: string, _url: string) => fixture('solidvps.html'));
    const results = await new SolidVpsAdapter(fetchHtml).check();

    expect(fetchHtml.mock.calls.map(([, url]) => url)).toEqual([
      'https://my.solidvps.com/store/kvm-budget-linux',
      'https://my.solidvps.com/store/solid-cloud-budget',
      'https://my.solidvps.com/store/epyc-cloud-vps',
      'https://my.solidvps.com/store/solid-cloud-storage',
      'https://my.solidvps.com/store/solid-cloud-nextcloud-vps',
      'https://my.solidvps.com/store/macos-vps',
    ]);
    // Same fixture reused per category; WHMCS product IDs are global, so they dedupe.
    expect(results).toHaveLength(2);
  });
});
