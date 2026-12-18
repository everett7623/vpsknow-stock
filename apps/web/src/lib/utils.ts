import type { Product } from '@vpsknow/database';
import { currencyPrefix } from '@vpsknow/shared';
import { DEFAULT_LOCALE, intlLocale, type Locale } from '@/lib/i18n/config';
import { dictionaries } from '@/lib/i18n/dictionaries';

const BILLING_LABELS_ZH: Readonly<Record<string, string>> = {
  hourly: '小时',
  monthly: '月',
  quarterly: '季',
  'semi-annually': '半年',
  annually: '年',
  biennially: '两年',
  triennially: '三年',
};

const BILLING_LABELS_EN: Readonly<Record<string, string>> = {
  hourly: 'hr',
  monthly: 'mo',
  quarterly: 'qtr',
  'semi-annually': '6mo',
  annually: 'yr',
  biennially: '2yr',
  triennially: '3yr',
};

const REGION_LABELS_ZH: Readonly<Record<string, string>> = {
  Asia: '亚洲',
  'US West': '美西',
  'US Central': '美中',
  'US East': '美东',
  Europe: '欧洲',
  Oceania: '大洋洲',
  Other: '其他',
};

export function formatRegionLabel(region: string, locale: Locale = DEFAULT_LOCALE): string {
  if (locale === 'zh') return REGION_LABELS_ZH[region] ?? region;
  return region;
}

export function formatBillingCycleLabel(cycle: string, locale: Locale = DEFAULT_LOCALE): string {
  if (locale === 'zh') {
    const map: Readonly<Record<string, string>> = {
      hourly: '小时付',
      monthly: '月付',
      quarterly: '季付',
      'semi-annually': '半年付',
      annually: '年付',
      biennially: '两年付',
      triennially: '三年付',
    };
    return map[cycle] ?? cycle;
  }
  return cycle.replace(/[-_]/g, ' ');
}

export function formatPrice(
  product: Pick<Product, 'priceCents' | 'billingCycle' | 'currency'>,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (!Number.isFinite(product.priceCents) || product.priceCents <= 0) {
    return dictionaries[locale].common.na;
  }
  const amount = (product.priceCents / 100).toFixed(2);
  const cycle = product.billingCycle;
  const suffix =
    locale === 'zh'
      ? (BILLING_LABELS_ZH[cycle] ?? cycle)
      : (BILLING_LABELS_EN[cycle] ?? cycle);
  return `${currencyPrefix(product.currency)}${amount}/${suffix}`;
}

export function formatRam(ramMb: number | null | undefined, naLabel: string): string {
  if (!ramMb || ramMb <= 0) return naLabel;
  if (ramMb >= 1024) {
    const gb = ramMb / 1024;
    const formatted = Number.isInteger(gb) ? gb.toFixed(0) : Number(gb.toFixed(2)).toString();
    return `${formatted} GB`;
  }
  return `${ramMb} MB`;
}

const BILLING_MONTHS: Readonly<Record<string, number>> = {
  monthly: 1,
  quarterly: 3,
  'semi-annually': 6,
  annually: 12,
  biennially: 24,
  triennially: 36,
};

/** Normalize mixed billing cycles before comparing plan prices. */
export function monthlyEquivalentCents(product: Pick<Product, 'priceCents' | 'billingCycle'>): number {
  return product.priceCents / (BILLING_MONTHS[product.billingCycle] ?? 1);
}

export function formatMonthlyEquivalent(
  product: Pick<Product, 'priceCents' | 'billingCycle' | 'currency'>,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (!Number.isFinite(product.priceCents) || product.priceCents <= 0) {
    return dictionaries[locale].common.na;
  }
  const unit = locale === 'zh' ? '月' : 'mo';
  return `${currencyPrefix(product.currency)}${(monthlyEquivalentCents(product) / 100).toFixed(2)} ${product.currency}/${unit}`;
}

/** Trim long scraped offer bodies before shipping to SSR HTML/RSC payloads. */
export function truncateOfferBody(
  body: string | null | undefined,
  maxLength = 260,
): string | null {
  const cleaned = body?.replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`;
}

export function formatDate(date: Date | string | null, locale: Locale = DEFAULT_LOCALE): string {
  if (!date) return dictionaries[locale].common.never;
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return dictionaries[locale].common.never;
  if (locale === 'zh') {
    const parts = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(parsed);
    const get = (type: Intl.DateTimeFormatPartTypes): string =>
      parts.find((part) => part.type === type)?.value ?? '';
    return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')} CST`;
  }
  return `${parsed.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

/** Human-friendly relative time for live monitoring UIs. */
export function formatRelativeTime(
  date: Date | string | null,
  now = Date.now(),
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (!date) return dictionaries[locale].common.unknown;
  const then = new Date(date).getTime();
  if (!Number.isFinite(then)) return dictionaries[locale].common.unknown;

  const deltaMs = then - now;
  const absMs = Math.abs(deltaMs);
  const rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto' });

  const minutes = Math.round(absMs / 60_000);
  const hours = Math.round(absMs / 3_600_000);
  const days = Math.round(absMs / 86_400_000);

  let value: number;
  let unit: Intl.RelativeTimeFormatUnit;

  if (absMs < 45_000) {
    value = Math.round(absMs / 1000);
    unit = 'second';
  } else if (minutes < 60) {
    value = minutes;
    unit = 'minute';
  } else if (hours < 48) {
    value = hours;
    unit = 'hour';
  } else {
    value = days;
    unit = 'day';
  }

  return rtf.format(deltaMs < 0 ? -value : value, unit);
}

/** Deep-link into the Telegram bot subscribe flow, optionally preselecting a provider. */
export function botSubscribeUrl(providerSlug?: string): string {
  const payload = providerSlug ? `subscribe_${providerSlug}` : 'subscribe';
  return `https://t.me/vpsknow_stock_bot?start=${encodeURIComponent(payload)}`;
}

export type StockAvailability = 'in' | 'out' | 'unknown';

export function resolveStockAvailability(
  inStock: boolean,
  availabilitySource?: string | null,
): StockAvailability {
  if (availabilitySource === 'catalog') return 'unknown';
  return inStock ? 'in' : 'out';
}

export function formatBandwidth(
  bandwidthTb: number | null | undefined,
  bandwidthLabel?: string | null,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = dictionaries[locale].common;
  const label = bandwidthLabel?.trim();
  if (label) {
    if (locale === 'zh' && /^(?:unmetered|unlimited)$/i.test(label)) {
      return t.unlimited;
    }
    return label;
  }
  if (bandwidthTb == null || bandwidthTb <= 0) return t.na;
  if (bandwidthTb >= 100) return t.unlimited;
  if (bandwidthTb >= 1) {
    const rounded = Number.isInteger(bandwidthTb) ? bandwidthTb.toFixed(0) : bandwidthTb.toFixed(1);
    return `${rounded} TB`;
  }
  return `${Math.round(bandwidthTb * 1000)} GB`;
}

export function formatIpv4(ipv4: boolean | null | undefined, locale: Locale = DEFAULT_LOCALE): string {
  const t = dictionaries[locale].common;
  if (ipv4 === true) return t.yes;
  if (ipv4 === false) return t.no;
  return t.na;
}
