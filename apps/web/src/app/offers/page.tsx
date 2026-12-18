import Link from 'next/link';
import type { Metadata } from 'next';
import { allowedOfferSourceUrl, listRegions } from '@vpsknow/shared';
import {
  getOfferFilterOptions,
  getOfferOrderUrl,
  getOffersPage,
  type OfferFilters,
} from '@/lib/data';
import { getDictionary } from '@/lib/i18n/get-locale';
import type { Locale } from '@/lib/i18n/config';
import { intlLocale } from '@/lib/i18n/config';
import { categoryLabel } from '@/lib/plan-tags';
import {
  formatBillingCycleLabel,
  formatRegionLabel,
  formatRelativeTime,
} from '@/lib/utils';

export const dynamic = 'force-dynamic';

const OFFERS_PER_PAGE = 24;

function hasOfferQueryParams(params: SearchParams): boolean {
  return Object.entries(params).some(([key, raw]) => {
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (!value || !value.trim() || value === 'all') return false;
    if (key === 'page' && value === '1') return false;
    return true;
  });
}

function parsePage(value: string | undefined): number {
  if (!value) return 1;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

function buildOffersQuery(filters: OfferFilters, page: number): string {
  const params = new URLSearchParams();
  if (filters.query) params.set('q', filters.query);
  if (filters.provider) params.set('provider', filters.provider);
  if (filters.category) params.set('category', filters.category);
  if (filters.region) params.set('region', filters.region);
  if (filters.location) params.set('location', filters.location);
  if (filters.billingCycle) params.set('billing', filters.billingCycle);
  if (filters.ipv4) params.set('ipv4', '1');
  if (filters.limitedOnly) params.set('limited', '1');
  if (filters.minPriceCents !== undefined) params.set('minPrice', (filters.minPriceCents / 100).toString());
  if (filters.maxPriceCents !== undefined) params.set('maxPrice', (filters.maxPriceCents / 100).toString());
  if (filters.sort && filters.sort !== 'newest') params.set('sort', filters.sort);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `?${query}` : '';
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const [{ dictionary }, params] = await Promise.all([getDictionary(), searchParams]);
  const title = dictionary.offers.title;
  const isFiltered = hasOfferQueryParams(params);
  return {
    title,
    description: dictionary.offers.subtitle,
    alternates: { canonical: '/offers' },
    ...(isFiltered ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title, description: dictionary.offers.subtitle },
  };
}

type SearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function priceCents(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const dollars = Number(value);
  if (!Number.isFinite(dollars) || dollars < 0) return undefined;
  return Math.round(dollars * 100);
}

function offerFilters(searchParams: SearchParams): OfferFilters {
  const sort = firstValue(searchParams.sort);
  const region = firstValue(searchParams.region);
  const query = firstValue(searchParams.q)?.trim();
  return {
    provider: firstValue(searchParams.provider),
    category: firstValue(searchParams.category),
    location: firstValue(searchParams.location),
    region: region && region !== 'all' ? region : undefined,
    billingCycle: firstValue(searchParams.billing),
    ipv4: firstValue(searchParams.ipv4) === '1' ? true : undefined,
    limitedOnly: firstValue(searchParams.limited) === '1' ? true : undefined,
    minPriceCents: priceCents(firstValue(searchParams.minPrice)),
    maxPriceCents: priceCents(firstValue(searchParams.maxPrice)),
    query: query || undefined,
    sort: sort === 'price_asc' || sort === 'price_desc' || sort === 'newest' ? sort : 'newest',
  };
}

function formatOfferPrice(
  priceCentsValue: number | null,
  priceText: string | null,
  currency: string | null,
  billingCycle: string | null,
  unavailable: string,
  locale: Locale,
): string {
  const cycleSuffix = billingCycle ? ` / ${formatBillingCycleLabel(billingCycle, locale)}` : '';
  if (priceText?.trim()) {
    return `${priceText.trim()}${cycleSuffix}`;
  }
  if (priceCentsValue === null || !currency) return unavailable;
  return `${currency} ${(priceCentsValue / 100).toFixed(2)}${cycleSuffix}`;
}

function formatPostedAt(
  value: Date | null,
  locale: Locale,
  recentlyDiscovered: string,
): string {
  if (!value) return recentlyDiscovered;
  return `${formatRelativeTime(value, Date.now(), locale)} (${value.toLocaleDateString(intlLocale(locale), { month: 'short', day: 'numeric', year: 'numeric' })})`;
}

export default async function OffersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<React.JSX.Element> {
  const rawParams = await searchParams;
  const filters = offerFilters(rawParams);
  const requestedPage = parsePage(firstValue(rawParams.page));
  const [{ locale, dictionary }, offersPage, options] = await Promise.all([
    getDictionary(),
    getOffersPage(filters, { page: requestedPage, pageSize: OFFERS_PER_PAGE }),
    getOfferFilterOptions(),
  ]);
  const offers = offersPage.items;
  const t = dictionary.offers;
  const tp = dictionary.providers;
  const minPrice = filters.minPriceCents === undefined ? '' : (filters.minPriceCents / 100).toString();
  const maxPrice = filters.maxPriceCents === undefined ? '' : (filters.maxPriceCents / 100).toString();
  const formKey = JSON.stringify(filters);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://stock.vpsknow.com';
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: t.title,
    description: t.subtitle,
    url: `${siteUrl}/offers`,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: offersPage.total,
      itemListElement: offers.slice(0, 20).map((offer, index) => ({
        '@type': 'ListItem',
        position: (offersPage.page - 1) * offersPage.pageSize + index + 1,
        name: offer.title,
      })),
    },
  };

  return (
    <main className="min-h-screen overflow-x-clip bg-background px-3 py-6 sm:px-4 sm:py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, '\\u003c'),
        }}
      />
      <div className="mx-auto w-full max-w-[1440px] space-y-8">
        <header className="space-y-2">
          <div>
            <p className="text-sm font-medium text-warning">{t.eyebrow}</p>
            <h1 className="mt-1 text-balance text-3xl font-bold tracking-tight text-foreground">{t.title}</h1>
            <p className="mt-2 text-pretty text-muted-foreground">{t.subtitle}</p>
          </div>
        </header>

        <form
          key={formKey}
          method="get"
          className="grid gap-3 border-y border-border py-5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5"
        >
          <label className="grid gap-1 text-xs text-muted-foreground">
            {t.search}
            <input
              name="q"
              defaultValue={filters.query || ''}
              placeholder={t.searchPlaceholder}
              className="h-10 min-w-0 rounded border border-border bg-card px-3 text-base text-foreground placeholder:text-muted-foreground/60 focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            {t.provider}
            <select name="provider" defaultValue={filters.provider || ''} className="h-10 rounded border border-border bg-card px-3 text-base text-foreground focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm">
              <option value="">{t.allProviders}</option>
              {options.providers.map((provider) => <option key={provider} value={provider}>{provider}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            {t.category}
            <select name="category" defaultValue={filters.category || ''} className="h-10 rounded border border-border bg-card px-3 text-base text-foreground focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm">
              <option value="">{t.allCategories}</option>
              {options.categories.map((category) => (
                <option key={category} value={category}>
                  {categoryLabel(category, dictionary.category)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            {t.region}
            <select name="region" defaultValue={filters.region || 'all'} className="h-10 rounded border border-border bg-card px-3 text-base text-foreground focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm">
              <option value="all">{t.allRegions}</option>
              {listRegions().map((region) => (
                <option key={region} value={region}>
                  {formatRegionLabel(region, locale)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            {t.location}
            <select name="location" defaultValue={filters.location || ''} className="h-10 rounded border border-border bg-card px-3 text-base text-foreground focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm">
              <option value="">{t.allLocations}</option>
              {options.locations.map((location) => <option key={location} value={location}>{location}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            {t.billing}
            <select name="billing" defaultValue={filters.billingCycle || ''} className="h-10 rounded border border-border bg-card px-3 text-base text-foreground focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm">
              <option value="">{t.allBilling}</option>
              {options.billingCycles.map((billingCycle) => (
                <option key={billingCycle} value={billingCycle}>
                  {formatBillingCycleLabel(billingCycle, locale)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            {t.network}
            <select name="ipv4" defaultValue={filters.ipv4 ? '1' : ''} className="h-10 rounded border border-border bg-card px-3 text-base text-foreground focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm">
              <option value="">{t.anyNetwork}</option>
              <option value="1">{t.ipv4Included}</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            {t.availability}
            <select name="limited" defaultValue={filters.limitedOnly ? '1' : ''} className="h-10 rounded border border-border bg-card px-3 text-base text-foreground focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm">
              <option value="">{t.anyStock}</option>
              <option value="1">{t.limitedOnly}</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            {t.minPrice}
            <input name="minPrice" type="number" min="0" max={maxPrice || undefined} step="0.01" defaultValue={minPrice} placeholder={t.any} className="h-10 min-w-0 rounded border border-border bg-card px-3 text-base text-foreground placeholder:text-muted-foreground/60 focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm" />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            {t.maxPrice}
            <input name="maxPrice" type="number" min={minPrice || '0'} step="0.01" defaultValue={maxPrice} placeholder={t.any} className="h-10 min-w-0 rounded border border-border bg-card px-3 text-base text-foreground placeholder:text-muted-foreground/60 focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm" />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            {t.sort}
            <select name="sort" defaultValue={filters.sort || 'newest'} className="h-10 rounded border border-border bg-card px-3 text-base text-foreground focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm">
              <option value="newest">{t.newest}</option>
              <option value="price_asc">{t.priceAsc}</option>
              <option value="price_desc">{t.priceDesc}</option>
            </select>
          </label>
          <div className="flex flex-wrap items-end gap-3 sm:col-span-2 lg:col-span-4 xl:col-span-5">
            <button type="submit" className="h-10 rounded bg-accent px-4 text-sm font-medium text-accent-foreground transition-colors hover:bg-stock-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {dictionary.common.applyFilters}
            </button>
            <Link href="/offers" className="h-10 rounded px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {dictionary.common.reset}
            </Link>
            <span className="w-full py-2 text-sm tabular-nums text-muted-foreground/80 sm:ml-auto sm:w-auto">
              {offersPage.total} {t.count}
              {offersPage.totalPages > 1
                ? ` · ${tp.pageOf
                    .replace('{current}', String(offersPage.page))
                    .replace('{total}', String(offersPage.totalPages))}`
                : ''}
            </span>
          </div>
        </form>

        {offers.length === 0 ? (
          <div className="rounded-lg border border-border bg-card p-8 text-center text-muted-foreground">
            {t.noMatch}
          </div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              {offers.map((offer) => (
                <article
                  key={offer.id}
                  className="min-w-0 overflow-hidden rounded-lg border border-border bg-card p-5 transition-colors hover:border-muted-foreground/40"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-xs font-medium text-muted-foreground">
                      {offer.provider || t.offerFallback}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {offer.couponCode && (
                        <span className="max-w-full break-all rounded bg-emerald-100 px-2 py-0.5 font-mono text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          {t.couponCode}: {offer.couponCode}
                        </span>
                      )}
                      {offer.isLimitedStock && (
                        <span className="whitespace-nowrap rounded bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700 dark:bg-orange-950 dark:text-orange-300">
                          {dictionary.offerTag.limitedBadge}
                        </span>
                      )}
                    </div>
                  </div>
                  <h2 className="break-words text-lg font-semibold text-foreground">{offer.title}</h2>
                  <p className="mt-2 line-clamp-3 break-words text-sm text-muted-foreground">
                    {offer.body || t.bodyFallback}
                  </p>
                  <div className="mt-4 grid grid-cols-1 gap-3 border-t border-border pt-4 text-sm sm:grid-cols-2">
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground/80">{t.price}</p>
                      <p className="font-mono tabular-nums text-stock">
                        {formatOfferPrice(
                          offer.priceCents,
                          offer.priceText,
                          offer.currency,
                          offer.billingCycle,
                          t.priceUnavailable,
                          locale,
                        )}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground/80">{t.locations}</p>
                      <p className="break-words text-foreground/80">
                        {offer.locations.join(', ') || t.unspecified}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground/80">{t.ipv4}</p>
                      <p className="text-foreground/80">
                        {offer.ipv4 === true
                          ? t.included
                          : offer.ipv4 === false
                            ? t.notIncluded
                            : t.unspecified}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <span className="text-muted-foreground/80">
                      {formatPostedAt(offer.postedAt, locale, t.recentlyDiscovered)}
                    </span>
                    <div className="flex gap-3">
                      {(() => {
                        const orderUrl = getOfferOrderUrl(offer.provider, offer.orderUrl);
                        return orderUrl ? (
                          <a
                            href={orderUrl}
                            target="_blank"
                            rel="noopener noreferrer nofollow sponsored"
                            className="font-medium text-stock hover:text-stock-strong"
                          >
                            {dictionary.common.order}
                          </a>
                        ) : null;
                      })()}
                      {(() => {
                        const sourceUrl = allowedOfferSourceUrl(offer.threadUrl);
                        return sourceUrl ? (
                          <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="text-foreground/80 hover:text-foreground">
                            {dictionary.common.source}
                          </a>
                        ) : null;
                      })()}
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {offersPage.totalPages > 1 && (
              <nav
                aria-label={tp.pagination}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm"
              >
                <span className="text-xs tabular-nums text-muted-foreground">
                  {tp.showingRange
                    .replace('{from}', String((offersPage.page - 1) * offersPage.pageSize + 1))
                    .replace(
                      '{to}',
                      String(Math.min(offersPage.page * offersPage.pageSize, offersPage.total)),
                    )
                    .replace('{total}', String(offersPage.total))}
                </span>
                <div className="flex items-center gap-2">
                  {offersPage.page > 1 ? (
                    <Link
                      href={`/offers${buildOffersQuery(filters, offersPage.page - 1)}`}
                      className="rounded border border-border px-3 py-1.5 text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {tp.previous}
                    </Link>
                  ) : (
                    <span className="rounded border border-border/50 px-3 py-1.5 text-muted-foreground/50">
                      {tp.previous}
                    </span>
                  )}
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {offersPage.page} / {offersPage.totalPages}
                  </span>
                  {offersPage.page < offersPage.totalPages ? (
                    <Link
                      href={`/offers${buildOffersQuery(filters, offersPage.page + 1)}`}
                      className="rounded border border-border px-3 py-1.5 text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {tp.next}
                    </Link>
                  ) : (
                    <span className="rounded border border-border/50 px-3 py-1.5 text-muted-foreground/50">
                      {tp.next}
                    </span>
                  )}
                </div>
              </nav>
            )}
          </>
        )}
      </div>
    </main>
  );
}
