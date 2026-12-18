import { describe, expect, it, vi } from 'vitest';
import { ACTIVE_PROVIDER_SLUGS } from '@vpsknow/shared';
import {
  CATEGORIES,
  PROVIDERS,
  REGIONS,
  formatSubscriptionStatus,
  mergeDeeplinkProvider,
  normalizeSubscriptionProviders,
  normalizeSubscriptionRegions,
  parseMaxPriceCents,
  parseMuteHours,
  parseSubscribeStartPayload,
  toggleFilter,
  toggleProvider,
} from './subscriptions.js';

describe('subscription helpers', () => {
  it('exposes the full active monitoring provider set', () => {
    const slugs = PROVIDERS.map(([slug]) => slug);
    expect(slugs).toEqual([...ACTIVE_PROVIDER_SLUGS]);
    expect(slugs).toHaveLength(33);
    expect(slugs).toEqual(
      expect.arrayContaining([
        'buyvm',
        'dmit',
        'evoxt',
        '666clouds',
        'yunyoo',
        'zorocloud',
        'rfchost',
        'liteserver',
        'hostdare',
        'akkocloud',
        'juhost',
        'digitalvirt',
        'tudcloud',
        'orangevps',
        'vmrack',
        'yinnet',
      ]),
    );
    expect(slugs).not.toContain('solidvps');
    expect(slugs).not.toContain('zgocloud');
    expect(slugs).not.toContain('vmiss');
    expect(slugs).not.toContain('tierhive');
    expect(slugs).not.toEqual(
      expect.arrayContaining([
        'alwyzon',
        'clouvider',
        'onidel',
        'hncloud',
        'alphavps',
        'kuroit',
        'haruka',
      ]),
    );
  });

  it('includes vds in selectable categories', () => {
    expect(CATEGORIES.map(([key]) => key)).toEqual(['vps', 'vds', 'storage', 'dedicated', 'nat_vps']);
  });

  it('uses coarse regions shared with the website', () => {
    expect(REGIONS).toEqual(expect.arrayContaining(['Asia', 'US West', 'Europe', 'Other']));
    expect(normalizeSubscriptionRegions(['Tokyo', 'Los Angeles'])).toEqual(['Asia', 'US West']);
    expect(normalizeSubscriptionRegions(['Asia', 'Europe'])).toEqual(['Asia', 'Europe']);
  });

  it('prunes inactive or removed provider slugs', () => {
    expect(normalizeSubscriptionProviders(['buyvm', 'zgocloud', 'solidvps', 'dmit'])).toEqual([
      'buyvm',
      'dmit',
    ]);
  });

  it('merges deeplink provider without erasing existing subscriptions', () => {
    expect(mergeDeeplinkProvider([], 'buyvm')).toEqual(['buyvm']);
    expect(mergeDeeplinkProvider(['dmit', 'bandwagonhost'], 'buyvm')).toEqual([
      'dmit',
      'bandwagonhost',
      'buyvm',
    ]);
    expect(mergeDeeplinkProvider(['buyvm', 'dmit'], 'buyvm')).toEqual(['buyvm', 'dmit']);
  });

  it('parses subscribe deep-link payloads with optional provider slug', () => {
    expect(parseSubscribeStartPayload('subscribe')).toEqual({
      mode: 'subscribe',
      providerSlug: null,
    });
    expect(parseSubscribeStartPayload('subscribe_buyvm')).toEqual({
      mode: 'subscribe',
      providerSlug: 'buyvm',
    });
    expect(parseSubscribeStartPayload('subscribe_unknownhost')).toEqual({
      mode: 'subscribe',
      providerSlug: null,
      invalidProviderSlug: 'unknownhost',
    });
    expect(parseSubscribeStartPayload('')).toBeNull();
  });

  it('parses mute duration with an eight-hour default and safe bounds', () => {
    expect(parseMuteHours('')).toBe(8);
    expect(parseMuteHours(' 24 ')).toBe(24);
    expect(parseMuteHours('0')).toBeNull();
    expect(parseMuteHours('169')).toBeNull();
    expect(parseMuteHours('eight')).toBeNull();
  });

  it('parses a maximum USD price and explicit limit removal', () => {
    expect(parseMaxPriceCents('12.50')).toBe(1250);
    expect(parseMaxPriceCents('off')).toBeNull();
    expect(parseMaxPriceCents('不限')).toBeNull();
    expect(parseMaxPriceCents('0')).toBeUndefined();
    expect(parseMaxPriceCents('12.999')).toBeUndefined();
  });

  it('formats active filters in Chinese with display names', () => {
    const status = formatSubscriptionStatus({
      providers: ['bandwagonhost', 'zgocloud'],
      regions: ['Tokyo'],
      categories: ['vps', 'nat_vps'],
      maxPriceCents: 1200,
      eventTypes: ['restock'],
      isActive: true,
      mutedUntil: null,
    });
    expect(status).toContain('状态：生效中');
    expect(status).toContain('监控商家：BandwagonHost');
    expect(status).not.toContain('zgocloud');
    expect(status).toContain('目标地区：亚洲 (Asia)');
    expect(status).toContain('产品分类：VPS、NAT VPS');
    expect(status).toContain('$12.00 USD/月');
  });

  it('reports an active future mute in Beijing time and disabled status before mute', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-27T00:00:00.000Z'));
    expect(
      formatSubscriptionStatus({
        providers: [],
        regions: [],
        categories: [],
        maxPriceCents: null,
        eventTypes: ['restock', 'offers'],
        isActive: true,
        mutedUntil: new Date('2026-07-27T08:00:00.000Z'),
      }),
    ).toContain('已静音至 2026/07/27 16:00:00 (北京时间)');

    // Disabled subscriptions must not appear as "muted".
    expect(
      formatSubscriptionStatus({
        providers: [],
        regions: [],
        categories: [],
        maxPriceCents: null,
        eventTypes: ['restock'],
        isActive: false,
        mutedUntil: new Date('2026-07-27T08:00:00.000Z'),
      }),
    ).toContain('状态：已停用');
    vi.useRealTimers();
  });

  it('toggles provider whitelist entries without duplicates', () => {
    expect(toggleProvider([], 'buyvm')).toEqual(['buyvm']);
    expect(toggleProvider(['buyvm', 'dmit'], 'buyvm')).toEqual(['dmit']);
    expect(toggleFilter(['Asia'], 'Europe')).toEqual(['Asia', 'Europe']);
  });
});
