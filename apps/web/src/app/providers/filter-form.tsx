import Link from 'next/link';
import { listRegions } from '@vpsknow/shared';
import type { Locale } from '@/lib/i18n/config';
import type { Dictionary } from '@/lib/i18n/dictionaries';
import { categoryLabel, lineTypeLabel } from '@/lib/plan-tags';
import { formatBillingCycleLabel, formatRegionLabel } from '@/lib/utils';
import {
  specsPresetLabel,
  type OfferFilter,
  type SortKey,
  type SpecPresets,
  type SpecsMode,
  type StockFilter,
} from './query';

interface ProvidersFilterFormProps {
  formKey: string;
  selectedSlug: string;
  specsMode: SpecsMode;
  stock: StockFilter;
  region: string;
  location: string;
  locations: string[];
  category: string;
  categories: string[];
  line: string;
  lineTypes: string[];
  ram: string;
  storage: string;
  disk: string;
  bw: string;
  cpu: string;
  ipv4Filter: string;
  billing: string;
  billingCycles: string[];
  currency: string;
  currencies: string[];
  offer: OfferFilter;
  minPrice: string;
  maxPrice: string;
  sort: SortKey;
  query: string;
  presets: SpecPresets;
  totalResults: number;
  currentPage: number;
  totalPages: number;
  priceFilterIgnored: boolean;
  locale: Locale;
  dictionary: Dictionary;
}

const INPUT_CLASS =
  'w-full rounded border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm';

export function ProvidersFilterForm({
  formKey,
  selectedSlug,
  specsMode,
  stock,
  region,
  location,
  locations,
  category,
  categories,
  line,
  lineTypes,
  ram,
  storage,
  disk,
  bw,
  cpu,
  ipv4Filter,
  billing,
  billingCycles,
  currency,
  currencies,
  offer,
  minPrice,
  maxPrice,
  sort,
  query,
  presets,
  totalResults,
  currentPage,
  totalPages,
  priceFilterIgnored,
  locale,
  dictionary,
}: ProvidersFilterFormProps): React.JSX.Element {
  const t = dictionary.providers;

  return (
    <form
      key={formKey}
      method="get"
      className="grid gap-3 rounded-lg border border-border bg-card p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5"
    >
      <input type="hidden" name="p" value={selectedSlug} />
      <label className="space-y-1 text-xs text-muted-foreground/80">
        {t.specsMode}
        <select name="mode" defaultValue={specsMode} className={INPUT_CLASS}>
          <option value="minimum">{t.minimum}</option>
          <option value="exact">{t.exact}</option>
        </select>
      </label>
      <label className="space-y-1 text-xs text-muted-foreground/80">
        {t.stock}
        <select name="stock" defaultValue={stock} className={INPUT_CLASS}>
          <option value="all">{dictionary.common.all}</option>
          <option value="in">{dictionary.stock.inStock}</option>
          <option value="out">{dictionary.stock.soldOut}</option>
          <option value="unknown">{dictionary.stock.unknown}</option>
        </select>
      </label>
      <label className="space-y-1 text-xs text-muted-foreground/80">
        {t.region}
        <select name="region" defaultValue={region} className={INPUT_CLASS}>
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
        <select name="location" defaultValue={location} className={INPUT_CLASS}>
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
        <select name="category" defaultValue={category} className={INPUT_CLASS}>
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
        <select name="line" defaultValue={line} className={INPUT_CLASS}>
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
        <select name="ram" defaultValue={ram} className={INPUT_CLASS}>
          {presets.ram.map((preset) => (
            <option key={preset.value} value={preset.value}>
              {specsPresetLabel(preset.label, specsMode)}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1 text-xs text-muted-foreground/80">
        {t.storage}
        <select name="storage" defaultValue={storage} className={INPUT_CLASS}>
          {presets.storage.map((preset) => (
            <option key={preset.value} value={preset.value}>
              {specsPresetLabel(preset.label, specsMode)}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1 text-xs text-muted-foreground/80">
        {t.diskType}
        <select name="disk" defaultValue={disk} className={INPUT_CLASS}>
          {presets.disk.map((preset) => (
            <option key={preset.value} value={preset.value}>
              {preset.label}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1 text-xs text-muted-foreground/80">
        {t.bandwidth}
        <select name="bw" defaultValue={bw} className={INPUT_CLASS}>
          {presets.bandwidth.map((preset) => (
            <option key={preset.value} value={preset.value}>
              {specsPresetLabel(preset.label, specsMode)}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1 text-xs text-muted-foreground/80">
        {t.cpu}
        <select name="cpu" defaultValue={cpu} className={INPUT_CLASS}>
          {presets.cpu.map((preset) => (
            <option key={preset.value} value={preset.value}>
              {specsPresetLabel(preset.label, specsMode)}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1 text-xs text-muted-foreground/80">
        {t.ipv4}
        <select name="ipv4" defaultValue={ipv4Filter} className={INPUT_CLASS}>
          <option value="all">{dictionary.common.any}</option>
          <option value="yes">{t.included}</option>
          <option value="no">{t.notIncluded}</option>
        </select>
      </label>
      <label className="space-y-1 text-xs text-muted-foreground/80">
        {t.billing}
        <select name="billing" defaultValue={billing} className={INPUT_CLASS}>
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
        <select name="currency" defaultValue={currency} className={INPUT_CLASS}>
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
        <select name="offer" defaultValue={offer} className={INPUT_CLASS}>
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
          placeholder={
            currency === 'all'
              ? dictionary.common.chooseCurrency
              : `${dictionary.common.anyCurrency} ${currency}`
          }
          className={INPUT_CLASS}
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
          placeholder={
            currency === 'all'
              ? dictionary.common.chooseCurrency
              : `${dictionary.common.anyCurrency} ${currency}`
          }
          className={INPUT_CLASS}
        />
      </label>
      <label className="space-y-1 text-xs text-muted-foreground/80">
        {t.sort}
        <select name="sort" defaultValue={sort} className={INPUT_CLASS}>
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
          className={INPUT_CLASS}
        />
      </label>
      <div className="flex flex-wrap items-end gap-3 sm:col-span-2 xl:col-span-2 2xl:col-span-1">
        <button
          type="submit"
          className="rounded bg-accent px-4 py-2 text-sm font-medium text-accent-foreground hover:bg-stock-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {dictionary.common.applyFilters}
        </button>
        <Link
          href={`/providers?p=${selectedSlug}`}
          className="rounded px-3 py-2 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {dictionary.common.reset}
        </Link>
        <span className="pb-2 text-xs tabular-nums text-muted-foreground/80">
          {totalResults} {t.shown}
          {totalPages > 1
            ? ` · ${t.pageOf
                .replace('{current}', String(currentPage))
                .replace('{total}', String(totalPages))}`
            : ''}
        </span>
      </div>
      {priceFilterIgnored && (
        <p className="text-xs text-warning sm:col-span-2 lg:col-span-3 xl:col-span-4 2xl:col-span-5">
          {t.currencyFilterTip}
        </p>
      )}
    </form>
  );
}
