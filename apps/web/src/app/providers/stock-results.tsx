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

export function MobileStockCards({
  products,
  productProviders,
  allProvidersSelected,
  locale,
  dictionary,
}: StockResultsProps): React.JSX.Element {
  const t = dictionary.providers;

  return (
    <div className="space-y-3 md:hidden">
      {products.length === 0 ? (
        <p className="rounded-lg border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground/80">
          {t.noMatch}
        </p>
      ) : (
        products.map((product) => {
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
                    className="break-words font-medium text-foreground hover:text-stock"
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
                  <dd className="inline font-mono tabular-nums text-foreground/80">
                    {product.cpu || dictionary.common.na}
                  </dd>
                </div>
                <div>
                  <dt className="inline text-muted-foreground/70">{t.ram} </dt>
                  <dd className="inline font-mono tabular-nums text-foreground/80">{ramLabel}</dd>
                </div>
                <div>
                  <dt className="inline text-muted-foreground/70">{t.storage} </dt>
                  <dd className="inline font-mono tabular-nums text-foreground/80">{storageLabel}</dd>
                </div>
                <div>
                  <dt className="inline text-muted-foreground/70">{t.bandwidth} </dt>
                  <dd className="inline font-mono tabular-nums text-foreground/80">
                    {formatBandwidth(product.bandwidthTb, product.bandwidthLabel, locale)}
                  </dd>
                </div>
                <div>
                  <dt className="inline text-muted-foreground/70">{t.ipv4} </dt>
                  <dd className="inline font-mono text-foreground/80">
                    {formatIpv4(product.ipv4, locale)}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <OfferBadge tag={tag} offerTag={dictionary.offerTag} />
                  <span className="font-mono tabular-nums text-stock">
                    {formatMonthlyEquivalent(product, locale)}
                    {product.priceCents > 0 && product.billingCycle !== 'monthly' && (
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
  );
}

export function DesktopStockTable({
  products,
  productProviders,
  allProvidersSelected,
  locale,
  dictionary,
}: StockResultsProps): React.JSX.Element {
  const t = dictionary.providers;

  return (
    <div className="hidden overflow-x-auto rounded-lg border border-border [-webkit-overflow-scrolling:touch] md:block">
      <table className="min-w-[1060px] w-full text-sm">
        <thead className="bg-card text-left text-muted-foreground">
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
        <tbody>
          {products.length === 0 ? (
            <tr>
              <td colSpan={13} className="px-4 py-8 text-center text-muted-foreground/80">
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
              return (
                <tr key={product.id} className="border-b border-border/60 bg-background">
                  <td className="px-3 py-2.5 font-medium text-foreground">
                    <Link
                      href={`/provider/${productProvider.slug}/${encodeURIComponent(product.productId)}`}
                      className="hover:text-stock"
                    >
                      {product.planName}
                    </Link>
                    {allProvidersSelected && (
                      <div className="mt-0.5 text-xs font-normal text-muted-foreground">
                        {productProvider.name}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-xs text-muted-foreground">
                    {categoryLabel(product.category, dictionary.category)}
                  </td>
                  <td className="px-3 py-2.5 text-foreground/80">{product.location}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-xs text-foreground/80">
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
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs tabular-nums text-foreground/80">
                    {product.cpu || dictionary.common.na}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs tabular-nums text-foreground/80">
                    {formatRam(product.ramMb, dictionary.common.na)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs tabular-nums text-foreground/80">
                    {product.storageGb
                      ? `${product.storageGb} GB ${product.storageType || ''}`.trim()
                      : dictionary.common.na}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs tabular-nums text-foreground/80">
                    {formatBandwidth(product.bandwidthTb, product.bandwidthLabel, locale)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-foreground/80">
                    {formatIpv4(product.ipv4, locale)}
                  </td>
                  <td className="px-3 py-2.5">
                    <OfferBadge tag={tag} offerTag={dictionary.offerTag} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums text-stock">
                    <div>{formatMonthlyEquivalent(product, locale)}</div>
                    {product.priceCents > 0 && product.billingCycle !== 'monthly' && (
                      <div className="text-xs text-muted-foreground/70">
                        {formatPrice(product, locale)} {product.currency} {dictionary.common.billed}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <StockBadge
                      inStock={product.inStock}
                      availabilitySource={product.availabilitySource}
                    />
                  </td>
                  <td className="sticky right-0 z-10 whitespace-nowrap border-l border-border/60 bg-background px-3 py-2.5">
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
  );
}
