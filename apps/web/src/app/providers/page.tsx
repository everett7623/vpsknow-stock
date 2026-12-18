import Link from 'next/link';
import type { Metadata } from 'next';
import { getProviderSiteUrl, getProviders } from '@/lib/data';
import { getDictionary } from '@/lib/i18n/get-locale';
import { formatDate, formatRelativeTime, resolveStockAvailability } from '@/lib/utils';
import { ProvidersFilterForm } from './filter-form';
import {
  PAGE_SIZE,
  buildPresets,
  buildQuery,
  filterProducts,
  hasProviderQueryParams,
  parseOffer,
  parsePage,
  parsePositiveNumber,
  parsePriceCents,
  parseSort,
  parseSpecsMode,
  parseStock,
  type SearchParams,
} from './query';
import { DesktopStockTable, MobileStockCards } from './stock-results';

export const dynamic = 'force-dynamic';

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

export default async function ProvidersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<React.JSX.Element> {
  const params = await searchParams;
  const [{ locale, dictionary }, providers] = await Promise.all([
    getDictionary(),
    getProviders(),
  ]);
  const t = dictionary.providers;
  const presets = buildPresets(t);
  const requestedSlug = params.p?.trim() || 'all';
  const selected =
    requestedSlug === 'all'
      ? null
      : (providers.find((provider) => provider.slug === requestedSlug) ?? null);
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
  const currency =
    requestedCurrency && currencies.includes(requestedCurrency)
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
    ...new Set(sourceProducts.flatMap((product) => (product.lineType ? [product.lineType] : []))),
  ].sort();
  const billingCycles = [...new Set(sourceProducts.map((product) => product.billingCycle))].sort();

  const products =
    providers.length > 0
      ? filterProducts(sourceProducts, {
          stock,
          location,
          region,
          category,
          line,
          offer,
          ramMinMb,
          storageMinGb,
          diskType: disk,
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
        })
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
  const totalProviderInStock = providers.reduce(
    (count, provider) =>
      count +
      provider.products.filter(
        (product) => resolveStockAvailability(product.inStock, product.availabilitySource) === 'in',
      ).length,
    0,
  );
  const totalProviderProducts = providers.reduce(
    (count, provider) => count + provider.products.length,
    0,
  );

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="flex min-h-[calc(100vh-3.5rem)] w-full flex-col lg:flex-row">
        <aside className="border-b border-border bg-background lg:sticky lg:top-14 lg:z-30 lg:h-[calc(100vh-3.5rem)] lg:w-64 lg:shrink-0 lg:self-start lg:overflow-y-auto lg:border-b-0 lg:border-r xl:w-72">
          <div className="space-y-3 p-3 sm:p-4 lg:space-y-4 lg:p-5">
            <div className="flex items-baseline justify-between gap-3 lg:block lg:space-y-1">
              <h1 className="text-lg font-bold text-foreground sm:text-xl">{t.title}</h1>
              <p className="text-xs tabular-nums text-muted-foreground/80">
                {providers.length} {t.monitored}
              </p>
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
                  <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground/80">
                    {totalProviderInStock}/{totalProviderProducts}
                  </span>
                </div>
              </Link>
              {providers.map((provider) => {
                const active = provider.slug === selected?.slug;
                const providerInStock = provider.products.filter(
                  (product) =>
                    resolveStockAvailability(product.inStock, product.availabilitySource) === 'in',
                ).length;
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
                      <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground/80">
                        {providerInStock}/{provider.products.length}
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
                <p className="text-sm tabular-nums text-muted-foreground/80">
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

              <ProvidersFilterForm
                formKey={formKey}
                selectedSlug={selected?.slug ?? 'all'}
                specsMode={specsMode}
                stock={stock}
                region={region}
                location={location}
                locations={locations}
                category={category}
                categories={categories}
                line={line}
                lineTypes={lineTypes}
                ram={ram}
                storage={storage}
                disk={disk}
                bw={bw}
                cpu={cpu}
                ipv4Filter={ipv4Filter}
                billing={billing}
                billingCycles={billingCycles}
                currency={currency}
                currencies={currencies}
                offer={offer}
                minPrice={minPrice}
                maxPrice={maxPrice}
                sort={sort}
                query={query}
                presets={presets}
                totalResults={products.length}
                currentPage={currentPage}
                totalPages={totalPages}
                priceFilterIgnored={priceFilterIgnored}
                locale={locale}
                dictionary={dictionary}
              />

              <MobileStockCards
                products={pagedProducts}
                productProviders={productProviders}
                allProvidersSelected={allProvidersSelected}
                locale={locale}
                dictionary={dictionary}
              />

              <DesktopStockTable
                products={pagedProducts}
                productProviders={productProviders}
                allProvidersSelected={allProvidersSelected}
                locale={locale}
                dictionary={dictionary}
              />

              {totalPages > 1 && (
                <nav
                  aria-label={t.pagination}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm"
                >
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {t.showingRange
                      .replace('{from}', String(pageStart + 1))
                      .replace('{to}', String(Math.min(pageStart + PAGE_SIZE, products.length)))
                      .replace('{total}', String(products.length))}
                  </span>
                  <div className="flex items-center gap-2">
                    {currentPage > 1 ? (
                      <Link
                        href={`/providers${buildQuery({ ...sharedParams, page: String(currentPage - 1) })}`}
                        className="rounded border border-border px-3 py-1.5 text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {t.previous}
                      </Link>
                    ) : (
                      <span className="rounded border border-border/50 px-3 py-1.5 text-muted-foreground/50">
                        {t.previous}
                      </span>
                    )}
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                      {currentPage} / {totalPages}
                    </span>
                    {currentPage < totalPages ? (
                      <Link
                        href={`/providers${buildQuery({ ...sharedParams, page: String(currentPage + 1) })}`}
                        className="rounded border border-border px-3 py-1.5 text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
