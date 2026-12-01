import { JITTER_FACTOR } from './constants.js';
import type { BillingCycle } from './types.js';

const CURRENCY_PREFIXES: Readonly<Record<string, string>> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  CAD: 'CA$',
  CNY: 'CN¥',
  JPY: 'JP¥',
  AUD: 'A$',
  NZD: 'NZ$',
  HKD: 'HK$',
  SGD: 'S$',
};

const ALLOWED_OFFER_SOURCE_HOSTS = new Set([
  'lowendtalk.com',
  'www.lowendtalk.com',
  'lowendbox.com',
  'www.lowendbox.com',
  'lowendspirit.com',
  'www.lowendspirit.com',
]);

/**
 * Public Source CTA may only point at the three approved offer forums.
 * Other hosts (including competitor stock sites) must never be shown.
 */
export function allowedOfferSourceUrl(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || !ALLOWED_OFFER_SOURCE_HOSTS.has(url.hostname)) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

/**
 * Return an unambiguous merchant-currency prefix for price display.
 * Unknown ISO codes remain visible instead of being mislabeled as USD.
 */
export function currencyPrefix(currency: string | null | undefined): string {
  const code = currency?.trim().toUpperCase();
  if (!code) return '';
  return CURRENCY_PREFIXES[code] ?? `${code} `;
}

/**
 * Add random jitter to an interval (±JITTER_FACTOR).
 * Returns milliseconds.
 */
export function withJitter(intervalMs: number): number {
  const jitter = intervalMs * JITTER_FACTOR;
  return intervalMs + (Math.random() * 2 - 1) * jitter;
}

/**
 * Convert a price to monthly equivalent in cents.
 */
export function toMonthlyCents(amountCents: number, cycle: BillingCycle): number {
  const divisors: Record<BillingCycle, number> = {
    hourly: 1 / 730,
    monthly: 1,
    quarterly: 3,
    'semi-annually': 6,
    annually: 12,
    biennially: 24,
    triennially: 36,
  };
  return Math.round(amountCents / divisors[cycle]);
}

const USD_EXCHANGE_RATES: Readonly<Record<string, number>> = {
  USD: 1,
  EUR: 1.09,
  GBP: 1.27,
  CAD: 0.72,
  CNY: 0.14,
  RMB: 0.14,
  JPY: 0.0067,
  AUD: 0.65,
  NZD: 0.59,
  HKD: 0.128,
  SGD: 0.74,
};

/**
 * Convert an amount in minor units (cents) from a supported ISO currency to approximate USD cents.
 * Returns null when the currency is unsupported.
 */
export function toUsdCents(
  amountCents: number,
  currency: string | null | undefined,
): number | null {
  const code = (currency?.trim() || 'USD').toUpperCase();
  const rate = USD_EXCHANGE_RATES[code];
  if (rate === undefined) return null;
  return Math.round(amountCents * rate);
}

/**
 * Normalize a price + currency + optional billing cycle to approximate monthly USD cents.
 */
export function toMonthlyUsdCents(
  amountCents: number,
  currency: string | null | undefined,
  cycle: string | null | undefined,
): number | null {
  const usdCents = toUsdCents(amountCents, currency);
  if (usdCents === null) return null;

  const validCycles: ReadonlySet<string> = new Set<BillingCycle>([
    'hourly',
    'monthly',
    'quarterly',
    'semi-annually',
    'annually',
    'biennially',
    'triennially',
  ]);
  const normalizedCycle: BillingCycle =
    cycle && validCycles.has(cycle) ? (cycle as BillingCycle) : 'monthly';
  return toMonthlyCents(usdCents, normalizedCycle);
}

/**
 * Sleep for the given number of milliseconds.
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
