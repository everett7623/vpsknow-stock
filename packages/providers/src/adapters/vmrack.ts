import * as cheerio from 'cheerio';
import type { BillingCycle } from '@vpsknow/shared';
import { fetchProviderHtml } from '../http.js';
import type { ProviderAdapter, StockResult } from '../types.js';

const PRICING_URL = 'https://www.vmrack.net/pricing';
const LEGACY_PRODUCT_URL = 'https://www.vmrack.net/vps';
const PLAN_PATTERN = /\b(?:L\d\.)?B?VPS(?:\.[A-Z0-9]+)+\b/i;

function numberFrom(text: string, pattern: RegExp): number {
  const match = text.match(pattern);
  return match ? Number.parseFloat(match[1]!) : 0;
}

interface Candidate {
  planName: string;
  text: string;
}

interface NuxtTraffic {
  traffic?: number;
  unit?: number;
}

interface NuxtVpsSet {
  name?: string;
  cpu?: string | number;
  mem?: string | number;
  sys_disk_capacity?: string | number;
  ip_num?: string | number;
  bandwidth?: string | number;
  tenancy?: string | number;
  price?: string | number;
  region_name?: string;
  traffic?: NuxtTraffic;
  stock_status?: number;
  official_web_show?: number;
}

function hydrateNuxtValue(arr: unknown[], index: number, seen = new Set<number>()): unknown {
  if (index < 0 || index >= arr.length || seen.has(index)) return undefined;
  const val = arr[index];
  if (val === null || typeof val !== 'object') return val;

  const nextSeen = new Set(seen);
  nextSeen.add(index);

  if (Array.isArray(val)) {
    const tag = val[0];
    if (
      (tag === 'ShallowReactive' || tag === 'Reactive' || tag === 'Ref')
      && typeof val[1] === 'number'
    ) {
      return hydrateNuxtValue(arr, val[1], nextSeen);
    }
    if (tag === 'Set') {
      return val.slice(1).map((item) => (typeof item === 'number' ? hydrateNuxtValue(arr, item, nextSeen) : item));
    }
    return val.map((item) => (typeof item === 'number' ? hydrateNuxtValue(arr, item, nextSeen) : item));
  }

  const out: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(val)) {
    out[key] = typeof raw === 'number' ? hydrateNuxtValue(arr, raw, nextSeen) : raw;
  }
  return out;
}

function parseLocalizedField(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  if (raw.trim().startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const record = parsed as Record<string, unknown>;
        if (typeof record.en === 'string' && record.en.trim()) return record.en.trim();
        const first = Object.values(record).find((v): v is string => typeof v === 'string' && v.trim().length > 0);
        if (first) return first.trim();
      }
    } catch {
      return raw.trim();
    }
  }
  return raw.trim();
}

function billingCycleFromTenancy(tenancy: string | number | undefined): BillingCycle {
  const months = Number(tenancy);
  if (months === 12) return 'annually';
  if (months === 6) return 'semi-annually';
  if (months === 3) return 'quarterly';
  return 'monthly';
}

function parseNuxtPricingPayload(html: string): StockResult[] | null {
  const match = html.match(/<script[^>]*id=["']__NUXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!match?.[1]) return null;

  let rawArray: unknown;
  try {
    rawArray = JSON.parse(match[1]);
  } catch {
    return null;
  }
  if (!Array.isArray(rawArray) || rawArray.length === 0) return null;

  const root = hydrateNuxtValue(rawArray, 0);
  if (!root || typeof root !== 'object' || Array.isArray(root)) return null;
  const data = (root as Record<string, unknown>).data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const pricing = (data as Record<string, unknown>)['product-pricing-data'];
  if (!pricing || typeof pricing !== 'object' || Array.isArray(pricing)) return null;
  const vpsSets = (pricing as Record<string, unknown>).vpsSets;
  if (!Array.isArray(vpsSets)) return null;

  const results: StockResult[] = [];
  for (const entry of vpsSets) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const item = entry as NuxtVpsSet;
    const planName = typeof item.name === 'string' ? item.name.trim() : '';
    if (!planName) continue;

    const cores = Math.round(Number(item.cpu) || 0);
    const ramGb = Number(item.mem) || 0;
    const diskGb = Math.round(Number(item.sys_disk_capacity) || 0);
    const priceCents = Math.round((Number(item.price) || 0) / 100);
    if (priceCents <= 0) continue;

    const trafficVal = typeof item.traffic?.traffic === 'number' ? item.traffic.traffic : 0;
    const trafficUnit = typeof item.traffic?.unit === 'number' ? item.traffic.unit : 2;
    let bandwidthTb = 0;
    let bandwidthLabel: string | undefined;
    if (trafficVal < 0) {
      bandwidthLabel = 'Unmetered';
    } else if (trafficUnit === 1) {
      bandwidthTb = Math.round((trafficVal / 1024) * 100) / 100;
      bandwidthLabel = `${trafficVal} GB`;
    } else if (trafficVal > 0) {
      bandwidthTb = trafficVal;
    }

    const portMbps = Number(item.bandwidth) || 0;
    const portLabel = portMbps >= 1000 ? `${portMbps / 1000}Gbps` : portMbps > 0 ? `${portMbps}Mbps` : undefined;
    const location = parseLocalizedField(item.region_name) || 'Los Angeles';
    const stockStatus = typeof item.stock_status === 'number' ? item.stock_status : 0;

    results.push({
      provider: 'vmrack',
      productId: `vmrack-${planName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      planName,
      location,
      category: 'vps',
      cpu: cores > 0 ? `${cores} vCPU${cores === 1 ? '' : 's'}` : 'Unknown',
      ramMb: Math.round(ramGb * 1024),
      storageGb: diskGb,
      storageType: 'NVMe',
      bandwidthTb,
      ipv4: (Number(item.ip_num) || 0) > 0,
      ipv6: false,
      price: priceCents,
      currency: 'USD',
      billingCycle: billingCycleFromTenancy(item.tenancy),
      inStock: stockStatus >= 2,
      orderUrl: PRICING_URL,
      ...(bandwidthLabel || portLabel
        ? { displaySpecs: { ...(bandwidthLabel ? { bandwidth: bandwidthLabel } : {}), ...(portLabel ? { port: portLabel } : {}) } }
        : {}),
    });
  }

  return results;
}

export class VMRackAdapter implements ProviderAdapter {
  readonly slug = 'vmrack';
  readonly name = 'VMRack';

  async check(): Promise<StockResult[]> {
    const html = await fetchProviderHtml(this.name, PRICING_URL);
    const results = this.parse(html);
    if (results.length === 0) throw new Error('VMRack returned no parseable featured VPS products');
    return results;
  }

  parse(html: string): StockResult[] {
    const nuxtResults = parseNuxtPricingPayload(html);
    if (nuxtResults !== null) return nuxtResults;

    const $ = cheerio.load(html);
    const candidates = new Map<string, Candidate>();

    $('div, article, li, tr').each((_, element) => {
      const text = $(element).text().replace(/\s+/g, ' ').trim();
      const planNames = text.match(new RegExp(PLAN_PATTERN.source, 'gi')) ?? [];
      const uniquePlanNames = [...new Map(planNames.map((name) => [name.toLowerCase(), name])).values()];
      if (uniquePlanNames.length !== 1) return;
      if (!/\$\s*\d+(?:\.\d+)?\s*\/\s*(?:mo|yr|year)/i.test(text)) return;
      if (
        !/\d+(?:\.\d+)?\s*(?:GB|TB)/i.test(text)
        || !/Sold Out|Low Stock|In Stock|Get Started|Buy now|Order|Deploy|Configure/i.test(text)
      ) {
        return;
      }

      const planName = uniquePlanNames[0]!;
      const current = candidates.get(planName);
      if (!current || text.length < current.text.length) {
        candidates.set(planName, { planName, text });
      }
    });

    return [...candidates.values()].map(({ planName, text }) => {
      const ramGb = numberFrom(text, /(\d+(?:\.\d+)?)\s*GB(?:\s+Memory)?/i);
      const storageGb = numberFrom(text, /(\d+(?:\.\d+)?)\s*GB\s*(?:System\s+Disk|Storage)/i);
      const cores = Math.round(numberFrom(text, /(\d+(?:\.\d+)?)\s*vCPU/i));
      const trafficTb = numberFrom(text, /(\d+(?:\.\d+)?)\s*TB\s*\/\s*mo/i);
      const trafficGb = numberFrom(text, /(\d+(?:\.\d+)?)\s*GB\s*\/\s*mo/i);
      const bandwidthTb = trafficTb > 0 ? trafficTb : trafficGb / 1024;
      const soldOut = /Sold Out/i.test(text);
      const yearly = /\$\s*\d+(?:\.\d+)?\s*\/\s*(?:yr|year)/i.test(text)
        && !/\$\s*\d+(?:\.\d+)?\s*\/\s*mo/i.test(text);
      const priceMatch = text.match(
        yearly
          ? /\$\s*(\d+(?:\.\d+)?)\s*\/\s*(?:yr|year)/i
          : /\$\s*(\d+(?:\.\d+)?)\s*\/\s*mo/i,
      );

      return {
        provider: this.slug,
        productId: `vmrack-${planName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        planName,
        location: /Los Angeles/i.test(text) ? 'Los Angeles' : 'Unknown',
        category: 'vps',
        cpu: cores > 0 ? `${cores} vCPU${cores === 1 ? '' : 's'}` : 'Unknown',
        ramMb: Math.round(ramGb * 1024),
        storageGb: Math.round(storageGb),
        storageType: /\bNVMe\b/i.test(text)
          ? 'NVMe'
          : /\bHDD\b/i.test(text)
            ? 'HDD'
            : /\bSSD\b/i.test(text)
              ? 'SSD'
              : 'Unknown',
        bandwidthTb,
        ipv4: /\bIPv4\b/i.test(text),
        ipv6: /\bIPv6\b/i.test(text),
        price: Math.round(Number.parseFloat(priceMatch?.[1] ?? '0') * 100),
        currency: 'USD',
        billingCycle: yearly ? 'annually' as const : 'monthly' as const,
        inStock: !soldOut && /Low Stock|In Stock|Get Started|Buy now|Order|Deploy|Configure/i.test(text),
        orderUrl: LEGACY_PRODUCT_URL,
      };
    });
  }
}
