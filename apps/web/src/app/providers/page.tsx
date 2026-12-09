import Link from 'next/link';
import type { Metadata } from 'next';
import { listRegions, resolveRegion } from '@vpsknow/shared';
import { StockBadge } from '@/components/stock-badge';
import {
  getProductOrderUrl,
  getProviderSiteUrl,
  getProviders,
  type ProviderWithProducts,
} from '@/lib/data';
import { getDictionary } from '@/lib/i18n/get-locale';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import {
  categoryLabel,
  detectPlanOfferTag,
  lineTypeLabel,
  offerTagLabel,
  type PlanOfferTag,
} from '@/lib/plan-tags';
import {
  botSubscribeUrl,
  formatBandwidth,
  formatBillingCycleLabel,
  formatDate,
  formatIpv4,
  formatMonthlyEquivalent,
  formatPrice,
  formatRam,
  formatRegionLabel,
  formatRelativeTime,
  monthlyEquivalentCents,
  resolveStockAvailability,
} from '@/lib/utils';

export const dynamic = 'force-dynamic';

function hasProviderQueryParams(params: SearchParams): boolean {
  return Object.entries(params).some(([key, value]) => {
    if (!value) return false;
    if (key === 'page' && value === '1') return false;
    if (value === 'all') return false;
    return true;
  });
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const [{ dictionary }, params] = await Promise.all([getDictionary(), searchParams]);
  const isFiltered = hasProviderQueryParams(params);
  return {
    title: dictionary.meta.stockTitle,
    description: dictionary.meta.stockDescription,
    alternates: { canonical: '/providers' },
    ...(isFiltered ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title: dictionary.meta.stockTitle,
      description: dictionary.meta.stockDescription,
    },
  };
}

type StockFilter = 'all' | 'in' | 'out' | 'unknown';
type OfferFilter = 'all' | 'special' | 'promo' | 'limited' | 'regular';
type SortKey = 'price_asc' | 'price_desc' | 'name';
type SpecsMode = 'minimum' | 'exact';

function buildPresets(t: Dictionary['providers']): {
  ram: ReadonlyArray<{ value: string; label: string }>;
  storage: ReadonlyArray<{ value: string; label: string }>;
  bandwidth: ReadonlyArray<{ value: string; label: string }>;
  cpu: ReadonlyArray<{ value: string; label: string }>;
  disk: ReadonlyArray<{ value: string; label: string }>;
} {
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

interface SearchParams {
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

const PAGE_SIZE = 50;

function parsePage(value: string | undefined): number {
  if (!value) return 1;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

function parseStock(value: string | undefined): StockFilter {
  if (value === 'in' || value === 'out' || value === 'unknown') return value;
  return 'all';
}

function parseOffer(value: string | undefined): OfferFilter {
  if (value === 'special' || value === 'promo' || value === 'limited' || value === 'regular') {
    return value;
  }
  return 'all';
}

function parseSort(value: string | undefined): SortKey {
  if (value === 'price_desc' || value === 'name') return value;
  return 'price_asc';
}

function parseSpecsMode(value: string | undefined): SpecsMode {
  return value === 'exact' ? 'exact' : 'minimum';
}

function parsePositiveNumber(value: string | undefined): number | null {
  if (!value || value === 'all') return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function parsePriceCents(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const dollars = Number(value);
  if (!Number.isFinite(dollars) || dollars < 0) return undefined;
  return Math.round(dollars * 100);
}

function parseCpuCores(cpu: string | null | undefined): number {
  if (!cpu) return 0;
  const match = cpu.match(/(\d+(?:\.\d+)?)/);
  return match ? Number.parseFloat(match[1]!) : 0;
}

function matchesDiskType(storageType: string | null | undefined, disk: string): boolean {
  if (disk === 'all') return true;
  const normalized = (storageType ?? '').toLowerCase();
  if (!normalized || normalized === 'unknown') return false;
  if (disk === 'nvme') return normalized.includes('nvme');
  // SSD filter includes NVMe — both are flash storage vs HDD.
  if (disk === 'ssd') return normalized.includes('ssd') || normalized.includes('nvme');
  if (disk === 'hdd') return normalized.includes('hdd') || normalized.includes('hard');
  return true;
}

function buildQuery(params: Record<string, string | undefined>): string {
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

function matchesBandwidthMin(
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

function specsPresetLabel(label: string, mode: SpecsMode): string {
  return mode === 'exact' ? label.replace('≥', '=') : label;
}

function filterProducts<T extends ProviderWithProducts['products'][number]>(
  sourceProducts: T[],
  stock: StockFilter,
  location: string,
  region: string,
  category: string,
  line: string,
  offer: OfferFilter,
  ramMinMb: number | null,
  storageMinGb: number | null,
  diskType: string,
  bandwidthMinTb: number | null,
  cpuMinCores: number | null,
  ipv4Filter: string,
  billing: string,
  currency: string,
  minPriceCents: number | undefined,
  maxPriceCents: number | undefined,
  query: string,
  sort: SortKey,
  specsMode: SpecsMode,
): T[] {
  const needle = query.trim().toLowerCase();
  let products = sourceProducts.filter((product) => {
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

  products = [...products].sort((a, b) => {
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

  return products;
}

/** Lower rank sorts first. Promo/Limited/Special pin above regular plans. */
function planOfferRank(planName: string, productId: string): number {
  const tag = detectPlanOfferTag(planName, productId);
  if (tag === 'promo') return 0;
  if (tag === 'limited') return 1;
  if (tag === 'special') return 2;
  return 3; // regular
}

/** Sink unusable rows ($0, missing RAM/disk, Unknown CPU) below real plans. */
function planJunkRank(product: {
  priceCents: number;
  ramMb: number | null;
  storageGb: number | null;
  cpu: string | null;
}): number {
  const missingSpecs = (product.ramMb ?? 0) <= 0
    || (product.storageGb ?? 0) <= 0
    || !product.cpu
    || product.cpu === 'Unknown';
  const zeroPrice = (product.priceCents ?? 0) <= 0;
  if (zeroPrice || missingSpecs) return 1;
  return 0;
}

function OfferBadge({
  tag,
  offerTag,
}: {
  tag: PlanOfferTag;
  offerTag: Dictionary['offerTag'];
}) {
  const label = offerTagLabel(tag, offerTag);
  if (!label || !tag) return <span className="text-muted-foreground/70">—</span>;

  const styles =
    tag === 'special'
      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-warning'
      : tag === 'promo'
        ? 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300'
        : 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300';

  return (
    <span className={`rounded px-2 py-0.5 text-xs font-medium ${styles}`}>{label}</span>
  );
}

export default async function ProvidersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const [{ locale, dictionary }, providers] = await Promise.all([
    getDictionary(),
    getProviders(),
  ]);
  const t = dictionary.providers;
  const presets = buildPresets(t);
  const requestedSlug = params.p?.trim() || 'all';
  const selected = requestedSlug === 'all'
    ? null
    : providers.find((provider) => provider.slug === requestedSlug) ?? null;
  const allProvidersSelected = selected === null;
  const scopedProviders = selected ? [selected] : providers;
  const sourceProducts = scopedProviders.flatMap((provider) => provider.products);
  const productProviders = new Map(
    scopedProviders.flatMap((provider) =>
      provider.products.map((product) => [product.id, provider] as const),
    ),
  );
  const stock = parseStock(params.stock);
  const sort = parseSort(params.sort);
  const specsMode = parseSpecsMode(params.mode);
  const location = params.location?.trim() || 'all';
  const region = params.region?.trim() || 'all';
  const category = params.category?.trim() || 'all';
  const line = params.line?.trim() || 'all';
  const offer = parseOffer(params.offer);
  const ram = params.ram?.trim() || 'all';
  const ramMinMb = parsePositiveNumber(ram);
  const storage = params.storage?.trim() || 'all';
  const storageMinGb = parsePositiveNumber(storage);
  const disk = params.disk?.trim() || 'all';
  const bw = params.bw?.trim() || 'all';
  const bandwidthMinTb = parsePositiveNumber(bw);
  const cpu = params.cpu?.trim() || 'all';
  const cpuMinCores = parsePositiveNumber(cpu);
  const ipv4Filter = params.ipv4?.trim() || 'all';
  const billing = params.billing?.trim() || 'all';
  const currencies = [...new Set(sourceProducts.map((product) => product.currency))].sort();
  const requestedCurrency = params.currency?.trim().toUpperCase();
  const currency = requestedCurrency && currencies.includes(requestedCurrency)
    ? requestedCurrency
    : currencies.length === 1
      ? currencies[0]!
      : 'all';
  const minPrice = params.minPrice?.trim() || '';
  const maxPrice = params.maxPrice?.trim() || '';
  const minPriceCents = parsePriceCents(minPrice || undefined);
  const maxPriceCents = parsePriceCents(maxPrice || undefined);
  const query = params.q?.trim() || '';

  const locations = [...new Set(sourceProducts.map((product) => product.location))].sort();
  const categories = [...new Set(sourceProducts.map((product) => product.category))].sort();
  const lineTypes = [
    ...new Set(sourceProducts.flatMap((product) => product.lineType ? [product.lineType] : [])),
  ].sort();
  const billingCycles = [...new Set(sourceProducts.map((product) => product.billingCycle))].sort();
  const products = providers.length > 0
    ? filterProducts(
        sourceProducts,
        stock,
        location,
        region,
        category,
        line,
        offer,
        ramMinMb,
        storageMinGb,
        disk,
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
      )
    : [];
  const inStockCount = sourceProducts.filter(
    (product) => resolveStockAvailability(product.inStock, product.availabilitySource) === 'in',
  ).length;
  const lastCheckedAt = sourceProducts.reduce<Date | null>((latest, product) => {
      if (!product.lastCheckedAt) return latest;
      return !latest || product.lastCheckedAt > latest ? product.lastCheckedAt : latest;
    }, null);

  const sharedParams = {
    p: selected?.slug ?? 'all',
    stock: stock === 'all' ? undefined : stock,
    location: location === 'all' ? undefined : location,
    region: region === 'all' ? undefined : region,
    category: category === 'all' ? undefined : category,
    line: line === 'all' ? undefined : line,
    offer: offer === 'all' ? undefined : offer,
    ram: ram === 'all' ? undefined : ram,
    storage: storage === 'all' ? undefined : storage,
    disk: disk === 'all' ? undefined : disk,
    bw: bw === 'all' ? undefined : bw,
    cpu: cpu === 'all' ? undefined : cpu,
    ipv4: ipv4Filter === 'all' ? undefined : ipv4Filter,
    billing: billing === 'all' ? undefined : billing,
    currency: currency === 'all' ? undefined : currency,
    minPrice: minPrice || undefined,
    maxPrice: maxPrice || undefined,
    q: query || undefined,
    sort: sort === 'price_asc' ? undefined : sort,
    mode: specsMode === 'minimum' ? undefined : specsMode,
  };
  const totalPages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const currentPage = Math.min(parsePage(params.page), totalPages);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const pagedProducts = products.slice(pageStart, pageStart + PAGE_SIZE);
  const formKey = JSON.stringify(sharedParams);
  const priceFilterIgnored =
    currency === 'all' && (minPriceCents !== undefined || maxPriceCents !== undefined);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="flex min-h-[calc(100vh-3.5rem)] w-full flex-col lg:flex-row">
        <aside className="sticky top-14 z-30 border-b border-border bg-background lg:h-[calc(100vh-3.5rem)] lg:w-64 lg:shrink-0 lg:self-start lg:overflow-y-auto lg:border-b-0 lg:border-r xl:w-72">
          <div className="space-y-3 p-3 sm:p-4 lg:space-y-4 lg:p-5">
            <div className="flex items-baseline justify-between gap-3 lg:block lg:space-y-1">
              <h1 className="text-lg font-bold text-foreground sm:text-xl">{t.title}</h1>
              <p className="text-xs text-muted-foreground/80">{providers.length} {t.monitored}</p>
            </div>

            <nav className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:gap-1 lg:px-0 lg:pb-0">
              <Link
                href={`/providers${buildQuery({ ...sharedParams, p: 'all' })}`}
                className={`shrink-0 rounded-md px-3 py-2 transition-colors lg:block lg:w-full ${
                  allProvidersSelected
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'bg-muted/60 text-foreground/80 hover:bg-muted hover:text-foreground lg:bg-transparent'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="whitespace-nowrap text-sm font-medium">{t.allProviders}</span>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground/80">
                    {providers.reduce((count, provider) => count + provider.products.filter(
                      (product) => resolveStockAvailability(
                        product.inStock,
                        product.availabilitySource,
                      ) === 'in',
                    ).length, 0)}
                    /{providers.reduce((count, provider) => count + provider.products.length, 0)}
                  </span>
                </div>
              </Link>
              {providers.map((provider) => {
                const active = provider.slug === selected?.slug;
                return (
                  <Link
                    key={provider.id}
                    href={`/providers${buildQuery({
                      ...sharedParams,
                      p: provider.slug,
                      location: undefined,
                      region: undefined,
                      category: undefined,
                      line: undefined,
                      offer: undefined,
                      ram: undefined,
                      storage: undefined,
                      disk: undefined,
                      bw: undefined,
                      cpu: undefined,
                      ipv4: undefined,
                      currency: undefined,
                      minPrice: undefined,
                      maxPrice: undefined,
                    })}`}
                    className={`shrink-0 rounded-md px-3 py-2 transition-colors lg:block lg:w-full ${
                      active
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-muted/60 text-foreground/80 hover:bg-muted hover:text-foreground lg:bg-transparent'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="whitespace-nowrap text-sm font-medium lg:truncate">
                        {provider.name}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-muted-foreground/80">
                        {provider.products.filter(
                          (product) =>
                            resolveStockAvailability(product.inStock, product.availabilitySource) === 'in',
                        ).length}
                        /{provider.products.length}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </nav>
          </div>
        </aside>

        <section className="min-w-0 flex-1 space-y-5 p-3 sm:p-5 lg:p-6">
          {providers.length === 0 ? (
            <p className="text-muted-foreground/80">{t.noActive}</p>
          ) : (
            <>
              <header className="space-y-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <h2 className="text-xl font-bold text-foreground sm:text-2xl">
                    {selected?.name ?? t.allProviders}
                  </h2>
                  {selected && (
                    <>
                      <a
                        href={getProviderSiteUrl(selected.slug, selected.website)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm text-stock hover:opacity-90"
                      >
                        {dictionary.common.officialSite}
                      </a>
                      <Link
                        href={`/provider/${selected.slug}`}
                        className="text-sm text-muted-foreground hover:text-foreground"
                      >
                        {dictionary.common.fullPage}
                      </Link>
                    </>
                  )}
                </div>
                <p className="text-sm text-muted-foreground/80">
                  {t.summary
                    .replace('{inStock}', String(inStockCount))
                    .replace('{plans}', String(sourceProducts.length))
                    .replace(
                      '{checked}',
                      lastCheckedAt
                        ? `${formatRelativeTime(lastCheckedAt, Date.now(), locale)} (${formatDate(lastCheckedAt, locale)})`
                        : t.lastCheckedUnknown,
                    )}
                </p>
              </header>

              <form
                key={formKey}
                method="get"
                className="grid gap-3 rounded-lg border border-border bg-card p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5"
              >
                <input type="hidden" name="p" value={selected?.slug ?? 'all'} />
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.specsMode}
                  <select
                    name="mode"
                    defaultValue={specsMode}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    <option value="minimum">{t.minimum}</option>
                    <option value="exact">{t.exact}</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.stock}
                  <select
                    name="stock"
                    defaultValue={stock}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    <option value="all">{dictionary.common.all}</option>
                    <option value="in">{dictionary.stock.inStock}</option>
                    <option value="out">{dictionary.stock.soldOut}</option>
                    <option value="unknown">{dictionary.stock.unknown}</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.region}
                  <select
                    name="region"
                    defaultValue={region}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    <option value="all">{t.allRegions}</option>
                    {listRegions().map((item) => (
                      <option key={item} value={item}>
                        {formatRegionLabel(item, locale)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.location}
                  <select
                    name="location"
                    defaultValue={location}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    <option value="all">{t.allLocations}</option>
                    {locations.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.category}
                  <select
                    name="category"
                    defaultValue={category}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    <option value="all">{t.allTypes}</option>
                    {categories.map((item) => (
                      <option key={item} value={item}>
                        {categoryLabel(item, dictionary.category)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.optimizedLine}
                  <select
                    name="line"
                    defaultValue={line}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    <option value="all">{t.allLines}</option>
                    {lineTypes.map((item) => (
                      <option key={item} value={item}>
                        {lineTypeLabel(item, t.standardLine)}
                      </option>
                    ))}
                    <option value="standard">{t.standardLine}</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.ram}
                  <select
                    name="ram"
                    defaultValue={ram}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    {presets.ram.map((preset) => (
                      <option key={preset.value} value={preset.value}>
                        {specsPresetLabel(preset.label, specsMode)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.storage}
                  <select
                    name="storage"
                    defaultValue={storage}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    {presets.storage.map((preset) => (
                      <option key={preset.value} value={preset.value}>
                        {specsPresetLabel(preset.label, specsMode)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.diskType}
                  <select
                    name="disk"
                    defaultValue={disk}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    {presets.disk.map((preset) => (
                      <option key={preset.value} value={preset.value}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.bandwidth}
                  <select
                    name="bw"
                    defaultValue={bw}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    {presets.bandwidth.map((preset) => (
                      <option key={preset.value} value={preset.value}>
                        {specsPresetLabel(preset.label, specsMode)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.cpu}
                  <select
                    name="cpu"
                    defaultValue={cpu}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    {presets.cpu.map((preset) => (
                      <option key={preset.value} value={preset.value}>
                        {specsPresetLabel(preset.label, specsMode)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.ipv4}
                  <select
                    name="ipv4"
                    defaultValue={ipv4Filter}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    <option value="all">{dictionary.common.any}</option>
                    <option value="yes">{t.included}</option>
                    <option value="no">{t.notIncluded}</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.billing}
                  <select
                    name="billing"
                    defaultValue={billing}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    <option value="all">{t.allCycles}</option>
                    {billingCycles.map((item) => (
                      <option key={item} value={item}>
                        {formatBillingCycleLabel(item, locale)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.currency}
                  <select
                    name="currency"
                    defaultValue={currency}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    <option value="all">{t.allCurrencies}</option>
                    {currencies.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.offer}
                  <select
                    name="offer"
                    defaultValue={offer}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    <option value="all">{t.allOffers}</option>
                    <option value="special">{dictionary.offerTag.special}</option>
                    <option value="promo">{dictionary.offerTag.promo}</option>
                    <option value="limited">{dictionary.offerTag.limited}</option>
                    <option value="regular">{dictionary.offerTag.regular}</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.minMonthly}
                  <input
                    name="minPrice"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue={minPrice}
                    placeholder={currency === 'all' ? dictionary.common.chooseCurrency : `${dictionary.common.anyCurrency} ${currency}`}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.maxMonthly}
                  <input
                    name="maxPrice"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue={maxPrice}
                    placeholder={currency === 'all' ? dictionary.common.chooseCurrency : `${dictionary.common.anyCurrency} ${currency}`}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80">
                  {t.sort}
                  <select
                    name="sort"
                    defaultValue={sort}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  >
                    <option value="price_asc">{t.sortPriceAsc}</option>
                    <option value="price_desc">{t.sortPriceDesc}</option>
                    <option value="name">{t.sortName}</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground/80 sm:col-span-2 xl:col-span-2">
                  {t.search}
                  <input
                    name="q"
                    defaultValue={query}
                    placeholder={t.searchPlaceholder}
                    className="w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  />
                </label>
                <div className="flex flex-wrap items-end gap-3 sm:col-span-2 xl:col-span-2 2xl:col-span-1">
                  <button
                    type="submit"
                    className="rounded bg-accent px-4 py-2 text-sm font-medium text-accent-foreground hover:bg-stock-strong"
                  >
                    {dictionary.common.applyFilters}
                  </button>
                  <Link
                    href={`/providers?p=${selected?.slug ?? 'all'}`}
                    className="rounded px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
                  >
                    {dictionary.common.reset}
                  </Link>
                  <span className="pb-2 text-xs tabular-nums text-muted-foreground/80">
                    {products.length} {t.shown}
                    {totalPages > 1
                      ? ` · ${t.pageOf
                          .replace('{current}', String(currentPage))
                          .replace('{total}', String(totalPages))}`
                      : ''}
                  </span>
                </div>
                {priceFilterIgnored && (
                  <p className="sm:col-span-2 lg:col-span-3 xl:col-span-4 2xl:col-span-5 text-xs text-warning">
                    {t.currencyFilterTip}
                  </p>
                )}
              </form>

              <div className="space-y-3 md:hidden">
                {pagedProducts.length === 0 ? (
                  <p className="rounded-lg border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground/80">
                    {t.noMatch}
                  </p>
                ) : (
                  pagedProducts.map((product) => {
                    const productProvider = productProviders.get(product.id);
                    if (!productProvider) return null;
                    const tag = detectPlanOfferTag(product.planName, product.productId);
                    const availability = resolveStockAvailability(
                      product.inStock,
                      product.availabilitySource,
                    );
                    const ramLabel = formatRam(product.ramMb, dictionary.common.na);
                    const storageLabel = product.storageGb
                      ? `${product.storageGb} GB ${product.storageType || ''}`.trim()
                      : dictionary.common.na;

                    return (
                      <article
                        key={product.id}
                        className="rounded-lg border border-border bg-card p-4"
                      >
                        <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <Link
                              href={`/provider/${productProvider.slug}/${encodeURIComponent(product.productId)}`}
                              className="font-medium text-foreground hover:text-stock"
                            >
                              {product.planName}
                            </Link>
                            <p className="text-sm text-muted-foreground">
                              {allProvidersSelected ? `${productProvider.name} · ` : ''}
                              {product.location} · {categoryLabel(product.category, dictionary.category)}
                              {product.lineType ? ` · ${lineTypeLabel(product.lineType, t.standardLine)}` : ''}
                            </p>
                          </div>
                          <StockBadge
                            inStock={product.inStock}
                            availabilitySource={product.availabilitySource}
                          />
                        </div>
                        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <div>
                            <dt className="inline text-muted-foreground/70">{t.cpu} </dt>
                            <dd className="inline font-mono text-foreground/80">
                              {product.cpu || dictionary.common.na}
                            </dd>
                          </div>
                          <div>
                            <dt className="inline text-muted-foreground/70">{t.ram} </dt>
                            <dd className="inline font-mono text-foreground/80">{ramLabel}</dd>
                          </div>
                          <div>
                            <dt className="inline text-muted-foreground/70">{t.storage} </dt>
                            <dd className="inline font-mono text-foreground/80">{storageLabel}</dd>
                          </div>
                          <div>
                            <dt className="inline text-muted-foreground/70">{t.bandwidth} </dt>
                            <dd className="inline font-mono text-foreground/80">
                              {formatBandwidth(product.bandwidthTb, product.bandwidthLabel, locale)}
                            </dd>
                          </div>
                          <div>
                            <dt className="inline text-muted-foreground/70">{t.ipv4} </dt>
                            <dd className="inline font-mono text-foreground/80">
                              {formatIpv4(product.ipv4, locale)}
                            </dd>
                          </div>
                          <div className="flex items-center gap-2">
                            <OfferBadge tag={tag} offerTag={dictionary.offerTag} />
                            <span className="font-mono text-stock">
                              {formatMonthlyEquivalent(product, locale)}
                              {product.billingCycle !== 'monthly' && (
                                <span className="ml-1 text-muted-foreground/70">
                                  ({formatPrice(product, locale)} {product.currency} {dictionary.common.billed})
                                </span>
                              )}
                            </span>
                          </div>
                        </dl>
                        <div className="mt-3 flex flex-wrap gap-3 text-sm">
                          {product.orderUrl && availability === 'in' ? (
                            <a
                              href={getProductOrderUrl(productProvider.slug, product.productId)}
                              target="_blank"
                              rel="noopener noreferrer nofollow sponsored"
                              className="font-medium text-stock hover:text-stock-strong"
                            >
                              {dictionary.common.order}
                            </a>
                          ) : availability !== 'in' ? (
                            <a
                              href={botSubscribeUrl(productProvider.slug)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sky-600 hover:text-sky-500 dark:text-sky-300"
                            >
                              {dictionary.common.notifyMe}
                            </a>
                          ) : null}
                          <Link
                            href={`/provider/${productProvider.slug}/${encodeURIComponent(product.productId)}`}
                            className="text-muted-foreground hover:text-foreground"
                          >
                            {dictionary.common.details}
                          </Link>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>

              <div className="hidden overflow-x-auto rounded-lg border border-border [-webkit-overflow-scrolling:touch] md:block">
                <table className="min-w-[1180px] w-full text-sm">
                  <thead className="bg-card text-left text-muted-foreground">
                    <tr className="border-b border-border">
                      <th className="px-4 py-3">{t.plan}</th>
                      <th className="px-4 py-3">{t.type}</th>
                      <th className="px-4 py-3">{t.location}</th>
                      <th className="px-4 py-3">{t.line}</th>
                      <th className="px-4 py-3">{t.cpu}</th>
                      <th className="px-4 py-3">{t.ram}</th>
                      <th className="px-4 py-3">{t.storage}</th>
                      <th className="px-4 py-3">{t.bandwidth}</th>
                      <th className="px-4 py-3">{t.ipv4}</th>
                      <th className="px-4 py-3">{t.offerCol}</th>
                      <th className="px-4 py-3">{t.priceMonthly}</th>
                      <th className="px-4 py-3">{t.status}</th>
                      <th className="px-4 py-3">{t.action}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedProducts.length === 0 ? (
                      <tr>
                        <td colSpan={13} className="px-4 py-8 text-center text-muted-foreground/80">
                          {t.noMatch}
                        </td>
                      </tr>
                    ) : (
                      pagedProducts.map((product) => {
                        const productProvider = productProviders.get(product.id);
                        if (!productProvider) return null;
                        const tag = detectPlanOfferTag(product.planName, product.productId);
                        const availability = resolveStockAvailability(
                          product.inStock,
                          product.availabilitySource,
                        );
                        return (
                          <tr key={product.id} className="border-b border-border/60">
                            <td className="px-4 py-3 font-medium text-foreground">
                              <Link
                                href={`/provider/${productProvider.slug}/${encodeURIComponent(product.productId)}`}
                                className="hover:text-stock"
                              >
                                {product.planName}
                              </Link>
                              {allProvidersSelected && (
                                <div className="mt-1 text-xs font-normal text-muted-foreground">
                                  {productProvider.name}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">
                              {categoryLabel(product.category, dictionary.category)}
                            </td>
                            <td className="px-4 py-3 text-foreground/80">{product.location}</td>
                            <td className="px-4 py-3 text-xs text-foreground/80">
                              <span className={product.lineType ? 'font-medium text-sky-700 dark:text-sky-300' : 'text-muted-foreground/70'}>
                                {lineTypeLabel(product.lineType, t.standardLine)}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-foreground/80">
                              {product.cpu || dictionary.common.na}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-foreground/80">
                              {formatRam(product.ramMb, dictionary.common.na)}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-foreground/80">
                              {product.storageGb
                                ? `${product.storageGb} GB ${product.storageType || ''}`.trim()
                                : dictionary.common.na}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-foreground/80">
                              {formatBandwidth(product.bandwidthTb, product.bandwidthLabel, locale)}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-foreground/80">
                              {formatIpv4(product.ipv4, locale)}
                            </td>
                            <td className="px-4 py-3">
                              <OfferBadge tag={tag} offerTag={dictionary.offerTag} />
                            </td>
                            <td className="px-4 py-3 font-mono text-stock">
                              <div>{formatMonthlyEquivalent(product, locale)}</div>
                              {product.billingCycle !== 'monthly' && (
                                <div className="text-xs text-muted-foreground/70">
                                  {formatPrice(product, locale)} {product.currency} {dictionary.common.billed}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <StockBadge
                                inStock={product.inStock}
                                availabilitySource={product.availabilitySource}
                              />
                            </td>
                            <td className="px-4 py-3">
                              {product.orderUrl && availability === 'in' ? (
                                <a
                                  href={getProductOrderUrl(productProvider.slug, product.productId)}
                                  target="_blank"
                                  rel="noopener noreferrer nofollow sponsored"
                                  className="font-medium text-stock hover:text-stock-strong"
                                >
                                  {dictionary.common.order}
                                </a>
                              ) : availability !== 'in' ? (
                                <a
                                  href={botSubscribeUrl(productProvider.slug)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-sky-600 hover:text-sky-500 dark:text-sky-300"
                                >
                                  {dictionary.common.notifyMe}
                                </a>
                              ) : (
                                <span className="text-muted-foreground/70">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <nav
                  aria-label={t.pagination}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm"
                >
                  <span className="text-xs text-muted-foreground">
                    {t.showingRange
                      .replace('{from}', String(pageStart + 1))
                      .replace('{to}', String(Math.min(pageStart + PAGE_SIZE, products.length)))
                      .replace('{total}', String(products.length))}
                  </span>
                  <div className="flex items-center gap-2">
                    {currentPage > 1 ? (
                      <Link
                        href={`/providers${buildQuery({ ...sharedParams, page: String(currentPage - 1) })}`}
                        className="rounded border border-border px-3 py-1.5 text-foreground hover:bg-muted"
                      >
                        {t.previous}
                      </Link>
                    ) : (
                      <span className="rounded border border-border/50 px-3 py-1.5 text-muted-foreground/50">
                        {t.previous}
                      </span>
                    )}
                    <span className="font-mono text-xs text-muted-foreground">
                      {currentPage} / {totalPages}
                    </span>
                    {currentPage < totalPages ? (
                      <Link
                        href={`/providers${buildQuery({ ...sharedParams, page: String(currentPage + 1) })}`}
                        className="rounded border border-border px-3 py-1.5 text-foreground hover:bg-muted"
                      >
                        {t.next}
                      </Link>
                    ) : (
                      <span className="rounded border border-border/50 px-3 py-1.5 text-muted-foreground/50">
                        {t.next}
                      </span>
                    )}
                  </div>
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
