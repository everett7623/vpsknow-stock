import {
  isActiveProviderSlug,
  listRegions,
  MONITORED_PROVIDER_ENTRIES,
  resolveRegion,
} from '@vpsknow/shared';

export interface SubscriptionStatus {
  providers: string[];
  regions: string[];
  categories: string[];
  maxPriceCents: number | null;
  eventTypes: string[];
  isActive: boolean;
  mutedUntil: Date | null;
}

/** Derived from shared MONITORED_PROVIDERS (seed + worker use the same source). */
export const PROVIDERS = MONITORED_PROVIDER_ENTRIES;

/** Coarse regions shared with the stock website filters. */
export const REGIONS = listRegions();

export const CATEGORIES = [
  ['vps', 'VPS'],
  ['vds', 'VDS'],
  ['storage', '存储型 Storage'],
  ['dedicated', '独立服务器 Dedicated'],
  ['nat_vps', 'NAT VPS'],
] as const;

export const REGION_LABELS: Readonly<Record<string, string>> = {
  Asia: '亚洲 (Asia)',
  'US West': '美西 (US West)',
  'US Central': '美中 (US Central)',
  'US East': '美东 (US East)',
  Europe: '欧洲 (Europe)',
  Oceania: '大洋洲 (Oceania)',
  Other: '其他 (Other)',
};

const PROVIDER_NAME_BY_SLUG = new Map<string, string>(
  PROVIDERS.map(([slug, name]) => [slug, name]),
);

const CATEGORY_LABEL_BY_KEY = new Map<string, string>(
  CATEGORIES.map(([key, label]) => [key, label]),
);

const EVENT_TYPE_LABELS: Readonly<Record<string, string>> = {
  restock: '补货提醒',
  offers: '优惠资讯',
};

export function providerDisplayName(slug: string): string {
  return PROVIDER_NAME_BY_SLUG.get(slug) ?? slug;
}

export function regionDisplayName(region: string): string {
  return REGION_LABELS[region] ?? region;
}

export function categoryDisplayName(category: string): string {
  return CATEGORY_LABEL_BY_KEY.get(category) ?? category;
}

/**
 * Drop stale/inactive provider slugs from a stored subscription whitelist.
 */
export function normalizeSubscriptionProviders(providers: string[]): string[] {
  if (providers.length === 0) return [];
  const unique = new Set<string>();
  for (const slug of providers) {
    if (isActiveProviderSlug(slug)) {
      unique.add(slug);
    }
  }
  return [...unique];
}

/**
 * Migrate legacy city filters (e.g. Tokyo) to coarse regions (Asia).
 */
export function normalizeSubscriptionRegions(regions: string[]): string[] {
  if (regions.length === 0) return [];
  const allowed = new Set(listRegions());
  const normalized = new Set<string>();
  for (const region of regions) {
    if (allowed.has(region)) {
      normalized.add(region);
      continue;
    }
    normalized.add(resolveRegion(region));
  }
  return [...normalized];
}

export function toggleFilter(selected: string[], value: string): string[] {
  return selected.includes(value)
    ? selected.filter((item) => item !== value)
    : [...selected, value];
}

export function toggleProvider(selected: string[], slug: string): string[] {
  return toggleFilter(selected, slug);
}

/**
 * Merge a deeplink provider slug into an existing subscription without erasing
 * previously selected providers. When the user watched all providers ([]),
 * narrow to the clicked provider as requested by the deeplink.
 */
export function mergeDeeplinkProvider(existingProviders: string[], slug: string): string[] {
  const normalized = normalizeSubscriptionProviders(existingProviders);
  if (normalized.length === 0) return [slug];
  return normalized.includes(slug) ? normalized : [...normalized, slug];
}

export function parseMuteHours(value: string): number | null {
  const normalized = value.trim();
  if (!normalized) return 8;
  if (!/^\d+$/.test(normalized)) return null;
  const hours = Number.parseInt(normalized, 10);
  return hours >= 1 && hours <= 168 ? hours : null;
}

export function parseMaxPriceCents(value: string): number | null | undefined {
  const normalized = value.trim().toLowerCase();
  if (['off', 'any', 'none', '不限', '取消'].includes(normalized)) return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return undefined;
  const amount = Number.parseFloat(normalized);
  if (amount < 0.01 || amount > 100_000) return undefined;
  return Math.round(amount * 100);
}

export function formatBeijingTimestamp(date: Date): string {
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}/${get('month')}/${get('day')} ${get('hour')}:${get('minute')}:${get('second')} (北京时间)`;
}

function formatList(values: string[], emptyLabel = '全部'): string {
  return values.length > 0 ? values.join('、') : emptyLabel;
}

export function formatSubscriptionStatus(subscription: SubscriptionStatus | null): string {
  if (!subscription) return '你还没有创建订阅，请发送 /subscribe 开始设置提醒。';

  // Always check isActive before mutedUntil so unsubscribed users are never shown as "muted".
  const statusText = !subscription.isActive
    ? '已停用（发送 /subscribe 重新开启）'
    : subscription.mutedUntil && subscription.mutedUntil > new Date()
      ? `已静音至 ${formatBeijingTimestamp(subscription.mutedUntil)}`
      : '生效中';

  const price =
    subscription.maxPriceCents === null
      ? '不限'
      : `≤ $${(subscription.maxPriceCents / 100).toFixed(2)} USD/月（折合月付）`;

  const providerNames = normalizeSubscriptionProviders(subscription.providers).map(providerDisplayName);
  const regionNames = normalizeSubscriptionRegions(subscription.regions).map(regionDisplayName);
  const categoryNames = subscription.categories.map(categoryDisplayName);
  const eventNames = subscription.eventTypes.map((type) => EVENT_TYPE_LABELS[type] ?? type);

  return [
    '📌 当前订阅状态',
    '',
    `状态：${statusText}`,
    `提醒类型：${formatList(eventNames, '未选择')}`,
    `监控商家：${formatList(providerNames)}`,
    `目标地区：${formatList(regionNames)}`,
    `产品分类：${formatList(categoryNames)}`,
    `预算上限：${price}`,
  ].join('\n');
}

export function parseSubscribeStartPayload(payload: string): {
  mode: 'subscribe';
  providerSlug: string | null;
  invalidProviderSlug?: string;
} | null {
  const normalized = payload.trim().toLowerCase();
  if (!normalized) return null;
  if (normalized === 'subscribe') return { mode: 'subscribe', providerSlug: null };
  if (normalized.startsWith('subscribe_')) {
    const slug = normalized.slice('subscribe_'.length);
    if (!slug || !isActiveProviderSlug(slug)) {
      return {
        mode: 'subscribe',
        providerSlug: null,
        ...(slug ? { invalidProviderSlug: slug } : {}),
      };
    }
    return { mode: 'subscribe', providerSlug: slug };
  }
  return null;
}
