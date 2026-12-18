import { resolveRegion } from '@vpsknow/shared';
import type { ProviderWithProducts } from '@/lib/data';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { detectPlanOfferTag } from '@/lib/plan-tags';
import { monthlyEquivalentCents, resolveStockAvailability } from '@/lib/utils';

export type StockFilter = 'all' | 'in' | 'out' | 'unknown';
export type OfferFilter = 'all' | 'special' | 'promo' | 'limited' | 'regular';
export type SortKey = 'price_asc' | 'price_desc' | 'name';
export type SpecsMode = 'minimum' | 'exact';

export interface SearchParams {
  p?: string;
  stock?: string;
  location?: string;
  region?: string;
  category?: string;
  line?: string;
  offer?: string;
  ram?: string;
  storage?: string;
  disk?: string;
  bw?: string;
  cpu?: string;
  billing?: string;
  currency?: string;
  ipv4?: string;
  minPrice?: string;
  maxPrice?: string;
  q?: string;
  sort?: string;
  mode?: string;
  page?: string;
}

export interface SpecPresets {
  ram: ReadonlyArray<{ value: string; label: string }>;
  storage: ReadonlyArray<{ value: string; label: string }>;
  bandwidth: ReadonlyArray<{ value: string; label: string }>;
  cpu: ReadonlyArray<{ value: string; label: string }>;
  disk: ReadonlyArray<{ value: string; label: string }>;
}

export const PAGE_SIZE = 50;

export function hasProviderQueryParams(params: SearchParams): boolean {
  return Object.entries(params).some(([key, value]) => {
    if (!value) return false;
    if (key === 'page' && value === '1') return false;
    if (value === 'all') return false;
    return true;
  });
}

export function buildPresets(t: Dictionary['providers']): SpecPresets {
  return {
    ram: [
      { value: 'all', label: t.anyRam },
      { value: '1024', label: t.ram1 },
      { value: '2048', label: t.ram2 },
      { value: '4096', label: t.ram4 },
      { value: '8192', label: t.ram8 },
      { value: '16384', label: t.ram16 },
    ],
    storage: [
      { value: 'all', label: t.anyDisk },
      { value: '20', label: t.disk20 },
      { value: '40', label: t.disk40 },
      { value: '80', label: t.disk80 },
      { value: '160', label: t.disk160 },
      { value: '320', label: t.disk320 },
      { value: '500', label: t.disk500 },
      { value: '1000', label: t.disk1tb },
    ],
    bandwidth: [
      { value: 'all', label: t.anyBandwidth },
      { value: '0.5', label: t.bw05 },
      { value: '1', label: t.bw1 },
      { value: '2', label: t.bw2 },
      { value: '5', label: t.bw5 },
      { value: '10', label: t.bw10 },
      { value: '100', label: t.bwUnmetered },
    ],
    cpu: [
      { value: 'all', label: t.anyCpu },
      { value: '1', label: t.cpu1 },
      { value: '2', label: t.cpu2 },
      { value: '4', label: t.cpu4 },
      { value: '8', label: t.cpu8 },
    ],
    disk: [
      { value: 'all', label: t.anyDiskType },
      { value: 'nvme', label: 'NVMe' },
      { value: 'ssd', label: 'SSD' },
      { value: 'hdd', label: 'HDD' },
    ],
  };
}

export function parsePage(value: string | undefined): number {
  if (!value) return 1;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

export function parseStock(value: string | undefined): StockFilter {
  if (value === 'in' || value === 'out' || value === 'unknown') return value;
  return 'all';
}

export function parseOffer(value: string | undefined): OfferFilter {
  if (value === 'special' || value === 'promo' || value === 'limited' || value === 'regular') {
    return value;
  }
  return 'all';
}

export function parseSort(value: string | undefined): SortKey {
  if (value === 'price_desc' || value === 'name') return value;
  return 'price_asc';
}

export function parseSpecsMode(value: string | undefined): SpecsMode {
  return value === 'exact' ? 'exact' : 'minimum';
}

export function parsePositiveNumber(value: string | undefined): number | null {
  if (!value || value === 'all') return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

export function parsePriceCents(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const dollars = Number(value);
  if (!Number.isFinite(dollars) || dollars < 0) return undefined;
  return Math.round(dollars * 100);
}

export function parseCpuCores(cpu: string | null | undefined): number {
  if (!cpu) return 0;
  const match = cpu.match(/(\d+(?:\.\d+)?)/);
  return match ? Number.parseFloat(match[1]!) : 0;
}

export function matchesDiskType(storageType: string | null | undefined, disk: string): boolean {
  if (disk === 'all') return true;
  const normalized = (storageType ?? '').toLowerCase();
  if (!normalized || normalized === 'unknown') return false;
  if (disk === 'nvme') return normalized.includes('nvme');
  // SSD filter includes NVMe — both are flash storage vs HDD.
  if (disk === 'ssd') return normalized.includes('ssd') || normalized.includes('nvme');
  if (disk === 'hdd') return normalized.includes('hdd') || normalized.includes('hard');
  return true;
}

export function buildQuery(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (!value) continue;
    if (key !== 'q' && value === 'all') continue;
    if (key === 'sort' && value === 'price_asc') continue;
    if (key === 'page' && value === '1') continue;
    search.set(key, value);
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

export function matchesBandwidthMin(
  bandwidthTb: number | null | undefined,
  bandwidthLabel: string | null | undefined,
  bandwidthMinTb: number | null,
): boolean {
  if (bandwidthMinTb === null) return true;
  const label = bandwidthLabel ?? '';
  if (/unmetered|unlimited/i.test(label) || (bandwidthTb ?? 0) >= 100) return true;
  if (bandwidthMinTb >= 100) return false;
  return (bandwidthTb ?? 0) >= bandwidthMinTb;
}

function matchesNumeric(value: number, target: number | null, mode: SpecsMode): boolean {
  if (target === null) return true;
  return mode === 'exact' ? value === target : value >= target;
}

export function specsPresetLabel(label: string, mode: SpecsMode): string {
  return mode === 'exact' ? label.replace('≥', '=') : label;
}

/** Lower rank sorts first. Promo/Limited/Special pin above regular plans. */
export function planOfferRank(planName: string, productId: string): number {
  const tag = detectPlanOfferTag(planName, productId);
  if (tag === 'promo') return 0;
  if (tag === 'limited') return 1;
  if (tag === 'special') return 2;
  return 3; // regular
}

/** Sink unusable rows ($0, missing RAM/disk, Unknown CPU) below real plans. */
export function planJunkRank(product: {
  priceCents: number;
  ramMb: number | null;
  storageGb: number | null;
  cpu: string | null;
}): number {
  const missingSpecs =
    (product.ramMb ?? 0) <= 0 ||
    (product.storageGb ?? 0) <= 0 ||
    !product.cpu ||
    product.cpu === 'Unknown';
  const zeroPrice = (product.priceCents ?? 0) <= 0;
  if (zeroPrice || missingSpecs) return 1;
  return 0;
}

export interface ProductFilterCriteria {
  stock: StockFilter;
  location: string;
  region: string;
  category: string;
  line: string;
  offer: OfferFilter;
  ramMinMb: number | null;
  storageMinGb: number | null;
  diskType: string;
  bandwidthMinTb: number | null;
  cpuMinCores: number | null;
  ipv4Filter: string;
  billing: string;
  currency: string;
  minPriceCents: number | undefined;
  maxPriceCents: number | undefined;
  query: string;
  sort: SortKey;
  specsMode: SpecsMode;
}

export function filterProducts<T extends ProviderWithProducts['products'][number]>(
  sourceProducts: T[],
  criteria: ProductFilterCriteria,
): T[] {
  const {
    stock,
    location,
    region,
    category,
    line,
    offer,
    ramMinMb,
    storageMinGb,
    diskType,
    bandwidthMinTb,
    cpuMinCores,
    ipv4Filter,
    billing,
    currency,
    minPriceCents,
    maxPriceCents,
    query,
    sort,
    specsMode,
  } = criteria;

  const needle = query.trim().toLowerCase();
  const filtered = sourceProducts.filter((product) => {
    const availability = resolveStockAvailability(product.inStock, product.availabilitySource);
    if (stock === 'in' && availability !== 'in') return false;
    if (stock === 'out' && availability !== 'out') return false;
    if (stock === 'unknown' && availability !== 'unknown') return false;
    if (location !== 'all' && product.location !== location) return false;
    if (region !== 'all' && resolveRegion(product.location) !== region) return false;
    if (category !== 'all' && product.category !== category) return false;
    if (line !== 'all' && (line === 'standard' ? product.lineType !== null : product.lineType !== line)) {
      return false;
    }
    if (billing !== 'all' && product.billingCycle !== billing) return false;
    if (currency !== 'all' && product.currency !== currency) return false;
    if (ipv4Filter === 'yes' && product.ipv4 !== true) return false;
    if (ipv4Filter === 'no' && product.ipv4 !== false) return false;
    if (!matchesNumeric(product.ramMb ?? 0, ramMinMb, specsMode)) return false;
    if (!matchesNumeric(product.storageGb ?? 0, storageMinGb, specsMode)) return false;
    if (!matchesDiskType(product.storageType, diskType)) return false;
    if (specsMode === 'exact' && (bandwidthMinTb === null || bandwidthMinTb < 100)) {
      if (!matchesNumeric(product.bandwidthTb ?? 0, bandwidthMinTb, specsMode)) return false;
    } else if (!matchesBandwidthMin(product.bandwidthTb, product.bandwidthLabel, bandwidthMinTb)) {
      return false;
    }
    if (!matchesNumeric(parseCpuCores(product.cpu), cpuMinCores, specsMode)) return false;
    if (currency !== 'all') {
      const monthlyPrice = monthlyEquivalentCents(product);
      if (minPriceCents !== undefined && monthlyPrice < minPriceCents) return false;
      if (maxPriceCents !== undefined && monthlyPrice > maxPriceCents) return false;
    }

    const tag = detectPlanOfferTag(product.planName, product.productId);
    if (offer === 'regular' && tag !== null) return false;
    if (offer !== 'all' && offer !== 'regular' && tag !== offer) return false;

    if (!needle) return true;
    return (
      product.planName.toLowerCase().includes(needle) ||
      product.location.toLowerCase().includes(needle) ||
      product.productId.toLowerCase().includes(needle) ||
      product.category.toLowerCase().includes(needle) ||
      (product.storageType ?? '').toLowerCase().includes(needle) ||
      (product.cpu ?? '').toLowerCase().includes(needle) ||
      (product.bandwidthLabel ?? '').toLowerCase().includes(needle) ||
      (product.lineType ?? '').toLowerCase().includes(needle)
    );
  });

  return [...filtered].sort((a, b) => {
    if (sort !== 'name') {
      // Monetary values are only comparable within the same currency.
      const currencyDelta = a.currency.localeCompare(b.currency);
      if (currencyDelta !== 0) return currencyDelta;
    }

    // Default browsing: Promo / Limited / Special first, then price.
    // Sink $0 / missing-spec / Unknown-heavy junk so deal-relevant plans surface.
    const junkDelta = planJunkRank(a) - planJunkRank(b);
    if (junkDelta !== 0) return junkDelta;

    if (sort === 'name') return a.planName.localeCompare(b.planName);

    if (sort === 'price_asc') {
      const offerDelta = planOfferRank(a.planName, a.productId) - planOfferRank(b.planName, b.productId);
      if (offerDelta !== 0) return offerDelta;
    }

    const left = monthlyEquivalentCents(a);
    const right = monthlyEquivalentCents(b);
    return sort === 'price_desc' ? right - left : left - right;
  });
}
