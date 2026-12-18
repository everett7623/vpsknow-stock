import { describe, expect, it } from 'vitest';
import {
  formatBandwidth,
  formatBillingCycleLabel,
  formatMonthlyEquivalent,
  formatPrice,
  formatRam,
  formatRegionLabel,
  resolveStockAvailability,
  truncateOfferBody,
} from './utils';

describe('apps/web utils', () => {
  it('formats prices per locale and hides zero or invalid prices as N/A', () => {
    expect(formatPrice({ priceCents: 1999, billingCycle: 'annually', currency: 'USD' }, 'zh')).toBe(
      '$19.99/年',
    );
    expect(formatPrice({ priceCents: 1999, billingCycle: 'annually', currency: 'USD' }, 'en')).toBe(
      '$19.99/yr',
    );
    expect(formatPrice({ priceCents: 0, billingCycle: 'monthly', currency: 'USD' }, 'zh')).toBe('暂无');
    expect(formatPrice({ priceCents: 0, billingCycle: 'monthly', currency: 'USD' }, 'en')).toBe('N/A');
  });

  it('formats monthly equivalent prices and hides zero prices', () => {
    expect(
      formatMonthlyEquivalent({ priceCents: 12000, billingCycle: 'annually', currency: 'USD' }, 'en'),
    ).toBe('$10.00 USD/mo');
    expect(
      formatMonthlyEquivalent({ priceCents: 12000, billingCycle: 'annually', currency: 'USD' }, 'zh'),
    ).toBe('$10.00 USD/月');
    expect(
      formatMonthlyEquivalent({ priceCents: 0, billingCycle: 'annually', currency: 'USD' }, 'en'),
    ).toBe('N/A');
  });

  it('truncates long scraped offer bodies cleanly', () => {
    expect(truncateOfferBody(null)).toBeNull();
    expect(truncateOfferBody('   ')).toBeNull();
    expect(truncateOfferBody('Hello   \n\n  world')).toBe('Hello world');
    const longText = 'A'.repeat(400);
    const trimmed = truncateOfferBody(longText, 100);
    expect(trimmed).not.toBeNull();
    expect(trimmed!.length).toBeLessThanOrEqual(100);
    expect(trimmed!.endsWith('…')).toBe(true);
  });

  it('formats billing cycles, regions, RAM, bandwidth, and availability', () => {
    expect(formatBillingCycleLabel('annually', 'zh')).toBe('年付');
    expect(formatBillingCycleLabel('semi-annually', 'en')).toBe('semi annually');
    expect(formatRegionLabel('US West', 'zh')).toBe('美西');
    expect(formatRegionLabel('US West', 'en')).toBe('US West');
    expect(formatRam(2048, 'N/A')).toBe('2 GB');
    expect(formatRam(512, 'N/A')).toBe('512 MB');
    expect(formatRam(0, 'N/A')).toBe('N/A');
    expect(formatBandwidth(0, 'Unmetered', 'zh')).toBe('不限流量');
    expect(formatBandwidth(1.5, null, 'en')).toBe('1.5 TB');
    expect(resolveStockAvailability(true, 'catalog')).toBe('unknown');
    expect(resolveStockAvailability(true, 'live')).toBe('in');
    expect(resolveStockAvailability(false, 'live')).toBe('out');
  });
});
