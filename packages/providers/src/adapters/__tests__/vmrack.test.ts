import { describe, expect, it } from 'vitest';
import { VMRackAdapter } from '../vmrack.js';

function buildNuxtHtml(payload: unknown[]): string {
  return `<!DOCTYPE html><html><body><script type="application/json" id="__NUXT_DATA__">${JSON.stringify(payload)}</script></body></html>`;
}

describe('VMRackAdapter (__NUXT_DATA__)', () => {
  it('parses vpsSets from /pricing Nuxt SSR payload with stock_status and traffic units', () => {
    const payload = [
      { data: 1 },
      { 'product-pricing-data': 2 },
      { vpsSets: 3 },
      [4, 15, 23],
      // Plan 1: in stock (stock_status = 3), TB traffic
      {
        name: 5,
        cpu: 6,
        mem: 6,
        sys_disk_capacity: 7,
        ip_num: 8,
        bandwidth: 9,
        tenancy: 8,
        price: 10,
        region_name: 11,
        traffic: 12,
        stock_status: 14,
      },
      'L2.VPS.DC2.2C2G.Base',
      '2',
      '30',
      '1',
      '5000',
      '78800',
      '{"zh-CN":"洛杉矶","en":"Los Angeles"}',
      { traffic: 13, unit: 13 },
      3,
      3,
      // Plan 2: low stock (stock_status = 2), unmetered traffic (-1)
      {
        name: 16,
        cpu: 6,
        mem: 17,
        sys_disk_capacity: 18,
        ip_num: 8,
        bandwidth: 19,
        tenancy: 8,
        price: 20,
        region_name: 11,
        traffic: 21,
        stock_status: 22,
      },
      'L2.BVPS.DC1.2C4G.Plus',
      '4',
      '40',
      '200',
      '1290000',
      { traffic: 30, unit: 22 },
      2,
      // Plan 3: sold out (stock_status = 1), GB traffic
      {
        name: 24,
        cpu: 6,
        mem: 6,
        sys_disk_capacity: 7,
        ip_num: 8,
        bandwidth: 25,
        tenancy: 8,
        price: 26,
        region_name: 11,
        traffic: 27,
        stock_status: 28,
      },
      'L3.VPS.2C2G.Base',
      '500',
      '139900',
      { traffic: 29, unit: 28 },
      1,
      1500,
      -1,
    ];

    const results = new VMRackAdapter().parse(buildNuxtHtml(payload));
    expect(results).toHaveLength(3);

    expect(results[0]).toMatchObject({
      provider: 'vmrack',
      productId: 'vmrack-l2-vps-dc2-2c2g-base',
      planName: 'L2.VPS.DC2.2C2G.Base',
      location: 'Los Angeles',
      cpu: '2 vCPUs',
      ramMb: 2048,
      storageGb: 30,
      storageType: 'NVMe',
      bandwidthTb: 3,
      price: 788,
      currency: 'USD',
      billingCycle: 'monthly',
      inStock: true,
      orderUrl: 'https://www.vmrack.net/pricing',
      displaySpecs: { port: '5Gbps' },
    });

    expect(results[1]).toMatchObject({
      productId: 'vmrack-l2-bvps-dc1-2c4g-plus',
      price: 12900,
      inStock: true,
      displaySpecs: { bandwidth: 'Unmetered', port: '200Mbps' },
    });

    expect(results[2]).toMatchObject({
      productId: 'vmrack-l3-vps-2c2g-base',
      price: 1399,
      inStock: false,
      bandwidthTb: 1.46,
      displaySpecs: { bandwidth: '1500 GB', port: '500Mbps' },
    });
  });
});
