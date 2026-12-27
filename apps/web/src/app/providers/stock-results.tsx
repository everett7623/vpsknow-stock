import Link from 'next/link';
import { StockBadge } from '@/components/stock-badge';
import { getProductOrderUrl, type ProviderWithProducts } from '@/lib/data';
import type { Locale } from '@/lib/i18n/config';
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
  formatIpv4,
  formatMonthlyEquivalent,
  formatPrice,
  formatRam,
  resolveStockAvailability,
} from '@/lib/utils';

type ProductRow = ProviderWithProducts['products'][number];

export function OfferBadge({
  tag,
  offerTag,
}: {
  tag: PlanOfferTag;
  offerTag: Dictionary['offerTag'];
}): React.JSX.Element {
  const label = offerTagLabel(tag, offerTag);
  if (!label || !tag) return <span className="text-muted-foreground/70">—</span>;

  const styles =
    tag === 'special'
      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-warning'
      : tag === 'promo'
        ? 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300'
        : 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300';

  return (
    <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${styles}`}>
      {label}
    </span>
  );
}

interface StockResultsProps {
  products: ProductRow[];
  productProviders: ReadonlyMap<string, ProviderWithProducts>;
  allProvidersSelected: boolean;
  locale: Locale;
  dictionary: Dictionary;
}

/**
 * Single-pass responsive inventory view: renders card grid on mobile (<md)
 * and a sticky-action data table on desktop (>=md) without duplicating rows
 * in the SSR HTML or RSC payload.
 */
export function StockResultsTable({
  products,
  productProviders,
  allProvidersSelected,
  locale,
  dictionary,
}: StockResultsProps): React.JSX.Element {
  const t = dictionary.providers;

  return (
    <div className="md:overflow-x-auto md:rounded-lg md:border md:border-border md:[-webkit-overflow-scrolling:touch]">
      <table className="block w-full text-sm md:table md:min-w-[1060px]">
        <thead className="hidden bg-card text-left text-muted-foreground md:table-header-group">
          <tr className="border-b border-border">
            <th className="px-3 py-2.5">{t.plan}</th>
            <th className="px-3 py-2.5">{t.type}</th>
            <th className="px-3 py-2.5">{t.location}</th>
            <th className="px-3 py-2.5">{t.line}</th>
            <th className="px-3 py-2.5">{t.cpu}</th>
            <th className="px-3 py-2.5">{t.ram}</th>
            <th className="px-3 py-2.5">{t.storage}</th>
            <th className="px-3 py-2.5">{t.bandwidth}</th>
            <th className="px-3 py-2.5">{t.ipv4}</th>
            <th className="px-3 py-2.5">{t.offerCol}</th>
            <th className="px-3 py-2.5">{t.priceMonthly}</th>
            <th className="px-3 py-2.5">{t.status}</th>
            <th className="sticky right-0 z-10 border-l border-border/60 bg-card px-3 py-2.5">
              {t.action}
            </th>
          </tr>
        </thead>
        <tbody className="block space-y-3 md:table-row-group md:space-y-0">
          {products.length === 0 ? (
            <tr className="block md:table-row">
              <td
                colSpan={13}
                className="block rounded-lg border border-border bg-card px-4 py-8 text-center text-muted-foreground/80 md:table-cell md:rounded-none md:border-0 md:bg-transparent"
              >
                {t.noMatch}
              </td>
            </tr>
          ) : (
            products.map((product) => {
              const productProvider = productProviders.get(product.id);
              if (!productProvider) return null;
              const tag = detectPlanOfferTag(product.planName, product.productId);
              const availability = resolveStockAvailability(
                product.inStock,
                product.availabilitySource,
              );
              const detailHref = `/provider/${productProvider.slug}/${encodeURIComponent(product.productId)}`;
              const storageLabel = product.storageGb
                ? `${product.storageGb} GB ${product.storageType || ''}`.trim()
                : dictionary.common.na;

              return (
                <tr
                  key={product.id}
                  className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-lg border border-border bg-card p-4 md:table-row md:rounded-none md:border-0 md:border-b md:border-border/60 md:bg-background md:p-0"
                >
                  <td className="order-1 col-span-2 block font-medium text-foreground md:table-cell md:px-3 md:py-2.5">
                    <Link href={detailHref} className="break-words hover:text-stock">
                      {product.planName}
                    </Link>
                    {allProvidersSelected && (
                      <div className="mt-0.5 text-xs font-normal text-muted-foreground">
                        {productProvider.name}
                      </div>
                    )}
                  </td>
                  <td className="order-4 block text-xs text-muted-foreground md:table-cell md:whitespace-nowrap md:px-3 md:py-2.5">
                    <span className="mr-1 text-muted-foreground/70 md:hidden">{t.type}</span>
                    {categoryLabel(product.category, dictionary.category)}
                  </td>
                  <td className="order-3 col-span-2 block text-xs text-muted-foreground md:table-cell md:px-3 md:py-2.5 md:text-sm md:text-foreground/80">
                    {product.location}
                  </td>
                  <td className="order-5 block text-xs text-foreground/80 md:table-cell md:whitespace-nowrap md:px-3 md:py-2.5">
                    <span className="mr-1 text-muted-foreground/70 md:hidden">{t.line}</span>
                    <span
                      className={
                        product.lineType
                          ? 'font-medium text-sky-700 dark:text-sky-300'
                          : 'text-muted-foreground/70'
                      }
                    >
                      {lineTypeLabel(product.lineType, t.standardLine)}
                    </span>
                  </td>
                  <td className="order-6 block font-mono text-xs tabular-nums text-foreground/80 md:table-cell md:whitespace-nowrap md:px-3 md:py-2.5">
                    <span className="mr-1 font-sans text-muted-foreground/70 md:hidden">{t.cpu}</span>
                    {product.cpu || dictionary.common.na}
                  </td>
                  <td className="order-7 block font-mono text-xs tabular-nums text-foreground/80 md:table-cell md:whitespace-nowrap md:px-3 md:py-2.5">
                    <span className="mr-1 font-sans text-muted-foreground/70 md:hidden">{t.ram}</span>
                    {formatRam(product.ramMb, dictionary.common.na)}
                  </td>
                  <td className="order-8 block font-mono text-xs tabular-nums text-foreground/80 md:table-cell md:whitespace-nowrap md:px-3 md:py-2.5">
                    <span className="mr-1 font-sans text-muted-foreground/70 md:hidden">{t.storage}</span>
                    {storageLabel}
                  </td>
                  <td className="order-9 block font-mono text-xs tabular-nums text-foreground/80 md:table-cell md:whitespace-nowrap md:px-3 md:py-2.5">
                    <span className="mr-1 font-sans text-muted-foreground/70 md:hidden">{t.bandwidth}</span>
                    {formatBandwidth(product.bandwidthTb, product.bandwidthLabel, locale)}
                  </td>
                  <td className="order-10 block font-mono text-xs text-foreground/80 md:table-cell md:whitespace-nowrap md:px-3 md:py-2.5">
                    <span className="mr-1 font-sans text-muted-foreground/70 md:hidden">{t.ipv4}</span>
                    {formatIpv4(product.ipv4, locale)}
                  </td>
                  <td className="order-11 block md:table-cell md:px-3 md:py-2.5">
                    <OfferBadge tag={tag} offerTag={dictionary.offerTag} />
                  </td>
                  <td className="order-12 col-span-2 block pt-1 font-mono tabular-nums text-stock md:table-cell md:whitespace-nowrap md:px-3 md:py-2.5">
                    <div>{formatMonthlyEquivalent(product, locale)}</div>
                    {product.priceCents > 0 && product.billingCycle !== 'monthly' && (
                      <div className="text-xs text-muted-foreground/70">
                        {formatPrice(product, locale)} {product.currency} {dictionary.common.billed}
                      </div>
                    )}
                  </td>
                  <td className="order-2 col-span-2 block md:table-cell md:px-3 md:py-2.5">
                    <StockBadge
                      inStock={product.inStock}
                      availabilitySource={product.availabilitySource}
                    />
                  </td>
                  <td className="order-[13] col-span-2 mt-1 flex flex-wrap items-center gap-3 border-t border-border/50 pt-2.5 text-sm md:sticky md:right-0 md:z-10 md:mt-0 md:table-cell md:whitespace-nowrap md:border-t-0 md:border-l md:border-border/60 md:bg-background md:px-3 md:py-2.5">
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
                      <span className="hidden text-muted-foreground/70 md:inline">—</span>
                    )}
                    <Link
                      href={detailHref}
                      className="text-muted-foreground hover:text-foreground md:hidden"
                    >
                      {dictionary.common.details}
                    </Link>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
