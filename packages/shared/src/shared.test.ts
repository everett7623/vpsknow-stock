import { describe, expect, it } from 'vitest';
import {
  ACTIVE_PROVIDER_SLUGS,
  MONITORED_PROVIDERS,
  allowedOfferSourceUrl,
  buildProductAffiliateUrl,
  buildStockGoUrl,
  currencyPrefix,
  detectOptimizedLine,
  generateShortLinkSlug,
  isActiveProviderSlug,
  listRegions,
  resolveAffiliateProviderSlug,
  resolveRegion,
  toMonthlyCents,
  toMonthlyUsdCents,
  toUsdCents,
} from './index.js';

describe('@vpsknow/shared utils', () => {
  it('allows only HTTPS URLs on approved offer source hosts', () => {
    expect(allowedOfferSourceUrl('https://lowendtalk.com/discussion/12345')).toBe(
      'https://lowendtalk.com/discussion/12345',
    );
    expect(allowedOfferSourceUrl('https://www.lowendbox.com/blog/test/')).toBe(
      'https://www.lowendbox.com/blog/test/',
    );
    expect(allowedOfferSourceUrl('https://lowendspirit.com/discussion/99')).toBe(
      'https://lowendspirit.com/discussion/99',
    );
    expect(allowedOfferSourceUrl('http://lowendtalk.com/discussion/12345')).toBeNull();
    expect(allowedOfferSourceUrl('https://evil.example.com/offer')).toBeNull();
    expect(allowedOfferSourceUrl('not a url')).toBeNull();
    expect(allowedOfferSourceUrl(null)).toBeNull();
  });

  it('formats known and unknown currency prefixes unambiguously', () => {
    expect(currencyPrefix('USD')).toBe('$');
    expect(currencyPrefix('eur')).toBe('€');
    expect(currencyPrefix('CAD')).toBe('CA$');
    expect(currencyPrefix('CNY')).toBe('CN¥');
    expect(currencyPrefix('CHF')).toBe('CHF ');
    expect(currencyPrefix('')).toBe('');
  });

  it('converts billing cycles and currencies to monthly USD cents', () => {
    expect(toMonthlyCents(12000, 'annually')).toBe(1000);
    expect(toMonthlyCents(3000, 'quarterly')).toBe(1000);
    expect(toUsdCents(1000, 'USD')).toBe(1000);
    expect(toUsdCents(1000, 'EUR')).toBe(1090);
    expect(toUsdCents(1000, 'XYZ')).toBeNull();
    expect(toMonthlyUsdCents(12000, 'USD', 'annually')).toBe(1000);
    expect(toMonthlyUsdCents(12000, 'EUR', 'annually')).toBe(1090);
    expect(toMonthlyUsdCents(12000, 'XYZ', 'annually')).toBeNull();
  });
});

describe('@vpsknow/shared regions and line types', () => {
  it('resolves aliases, cities, Chinese names, and direct regions', () => {
    expect(resolveRegion('Asia')).toBe('Asia');
    expect(resolveRegion('lax')).toBe('US West');
    expect(resolveRegion('DC6 CN2 GIA-E')).toBe('US West');
    expect(resolveRegion('香港')).toBe('Asia');
    expect(resolveRegion('法兰克福')).toBe('Europe');
    expect(resolveRegion('Sydney')).toBe('Oceania');
    expect(resolveRegion('Dallas')).toBe('US Central');
    expect(resolveRegion('New York')).toBe('US East');
    expect(resolveRegion('Unknown Mars')).toBe('Other');
    expect(listRegions()).toContain('Asia');
  });

  it('detects specific optimized routes before generic ones', () => {
    expect(detectOptimizedLine('LA DC6 CN2 GIA-E Special')).toBe('CN2 GIA-E');
    expect(detectOptimizedLine('Los Angeles CN2 GIA')).toBe('CN2 GIA');
    expect(detectOptimizedLine('HK CMIN2 Pro')).toBe('CMIN2');
    expect(detectOptimizedLine('DE AS9929')).toBeNull();
    expect(detectOptimizedLine('DE 9929 Direct')).toBe('9929');
    expect(detectOptimizedLine('Regular KVM VPS')).toBeNull();
  });
});

describe('@vpsknow/shared affiliate and monitored providers', () => {
  it('builds deduplicated short link slugs and stock.vpsknow.com /go URLs', () => {
    expect(generateShortLinkSlug('bandwagonhost')).toBe('bandwagonhost');
    expect(generateShortLinkSlug('buyvm', 'buyvm-slice-1024-lv')).toBe('buyvm-slice-1024-lv');
    expect(generateShortLinkSlug('dmit', 'pvm-lax-pro')).toBe('dmit-pvm-lax-pro');
    expect(buildStockGoUrl('dmit', 'pvm-lax-pro')).toBe(
      'https://stock.vpsknow.com/go/dmit-pvm-lax-pro',
    );
  });

  it('resolves provider aliases and generates product affiliate URLs', () => {
    expect(resolveAffiliateProviderSlug('BWH')).toBe('bandwagonhost');
    expect(resolveAffiliateProviderSlug('GreenCloud')).toBe('greencloudvps');
    expect(resolveAffiliateProviderSlug('Yinnet')).toBe('yinnet');
    expect(resolveAffiliateProviderSlug('Haruka Network')).toBe('haruka');
    expect(resolveAffiliateProviderSlug('UnknownProvider123')).toBeNull();

    const bwgUrl = buildProductAffiliateUrl(
      'bandwagonhost',
      'https://bwh81.net/cart.php?a=add&pid=95',
      '95',
    );
    expect(bwgUrl).toContain('pid=95');
    expect(bwgUrl).toContain('aff=');

    const yinnetUrl = buildProductAffiliateUrl(
      'yinnet',
      'https://www.yin-net.com/index.php?rp=/store/sgvps/sgvps2',
      '113',
    );
    expect(yinnetUrl).toBe('https://www.yin-net.com/aff.php?aff=351&pid=113');

    const harukaUrl = buildProductAffiliateUrl(
      'haruka',
      'https://billing.haruka.cloud/cart.php?a=add&pid=75',
      '75',
    );
    expect(harukaUrl).toBe('https://billing.haruka.cloud/aff.php?aff=51&pid=75');
  });

  it('keeps MONITORED_PROVIDERS unique and consistent with ACTIVE_PROVIDER_SLUGS', () => {
    const uniqueSlugs = new Set(ACTIVE_PROVIDER_SLUGS);
    expect(uniqueSlugs.size).toBe(MONITORED_PROVIDERS.length);
    expect(isActiveProviderSlug('bandwagonhost')).toBe(true);
    expect(isActiveProviderSlug('vmrack')).toBe(true);
    expect(isActiveProviderSlug('yinnet')).toBe(true);
    expect(isActiveProviderSlug('not-a-provider')).toBe(false);
    expect(resolveRegion('Coventry')).toBe('Europe');
    expect(resolveRegion('Taipei')).toBe('Asia');
  });
});
