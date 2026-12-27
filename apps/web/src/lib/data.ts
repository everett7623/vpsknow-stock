import { cache } from 'react';
import { prisma, Prisma } from '@vpsknow/database';
import {
  ACTIVE_PROVIDER_SLUGS,
  generateShortLinkSlug,
  isActiveProviderSlug,
  resolveAffiliateProviderSlug,
  resolveRegion,
} from '@vpsknow/shared';
import { withTtlCache } from './ttl-cache';
import { truncateOfferBody } from './utils';

const STOCK_CACHE_TTL_MS = 30_000;
const OFFERS_CACHE_TTL_MS = 60_000;
const FILTER_OPTIONS_CACHE_TTL_MS = 120_000;

const activeProviderWhere = {
  isActive: true,
  slug: { in: [...ACTIVE_PROVIDER_SLUGS] as string[] },
};

const providerSelect = {
  id: true,
  slug: true,
  name: true,
  website: true,
  tier: true,
  products: {
    orderBy: { priceCents: 'asc' as const },
    select: {
      id: true,
      providerId: true,
      productId: true,
      planName: true,
      category: true,
      location: true,
      cpu: true,
      ramMb: true,
      storageGb: true,
      storageType: true,
      bandwidthTb: true,
      bandwidthLabel: true,
      lineType: true,
      ipv4: true,
      availabilitySource: true,
      priceCents: true,
      currency: true,
      billingCycle: true,
      inStock: true,
      lastCheckedAt: true,
      orderUrl: true,
    },
  },
} as const;

export type ProviderWithProducts = Prisma.ProviderGetPayload<{
  select: typeof providerSelect;
}>;

const stockEventInclude = {
  product: { include: { provider: true } },
} as const;

export type StockEventWithProduct = Prisma.StockEventGetPayload<{
  include: typeof stockEventInclude;
}>;

const productDetailInclude = {
  provider: true,
  stockEvents: {
    orderBy: { detectedAt: 'desc' as const },
    take: 50,
  },
  stockChecks: {
    where: { priceCents: { not: null } },
    orderBy: { checkedAt: 'desc' as const },
    take: 100,
  },
} as const;

export type ProductDetail = Prisma.ProductGetPayload<{
  include: typeof productDetailInclude;
}>;

const hasDatabase = Boolean(process.env.DATABASE_URL);

export async function getProviders(): Promise<ProviderWithProducts[]> {
  if (!hasDatabase) return [];
  return withTtlCache('providers:active', STOCK_CACHE_TTL_MS, () =>
    prisma.provider.findMany({
      where: activeProviderWhere,
      orderBy: { name: 'asc' },
      select: providerSelect,
    }),
  );
}

export const getProviderBySlug = cache(async (slug: string): Promise<ProviderWithProducts | null> => {
  if (!hasDatabase) return null;
  if (!isActiveProviderSlug(slug)) return null;
  return withTtlCache(`provider:${slug}`, STOCK_CACHE_TTL_MS, () =>
    prisma.provider.findFirst({
      where: { slug, isActive: true },
      select: providerSelect,
    }),
  );
});

export const getProductDetail = cache(
  async (providerSlug: string, productId: string): Promise<ProductDetail | null> => {
    if (!hasDatabase) return null;
    if (!isActiveProviderSlug(providerSlug)) return null;
    return prisma.product.findFirst({
      where: {
        productId,
        provider: { slug: providerSlug, isActive: true },
      },
      include: productDetailInclude,
    });
  },
);

export async function getLatestRestocks(
  limit = 10,
): Promise<StockEventWithProduct[]> {
  if (!hasDatabase) return [];
  return withTtlCache(`stock:restocks:${limit}`, STOCK_CACHE_TTL_MS, () =>
    prisma.stockEvent.findMany({
      where: {
        eventType: 'restock',
        product: { provider: activeProviderWhere },
      },
      orderBy: { detectedAt: 'desc' },
      take: limit,
      include: stockEventInclude,
    }),
  );
}

export async function getRecentlySoldOut(
  limit = 10,
): Promise<StockEventWithProduct[]> {
  if (!hasDatabase) return [];
  return withTtlCache(`stock:soldout:${limit}`, STOCK_CACHE_TTL_MS, () =>
    prisma.stockEvent.findMany({
      where: {
        eventType: 'sold_out',
        product: { provider: activeProviderWhere },
      },
      orderBy: { detectedAt: 'desc' },
      take: limit,
      include: stockEventInclude,
    }),
  );
}

export async function getRecentStockEvents(
  limit = 20,
): Promise<StockEventWithProduct[]> {
  if (!hasDatabase) return [];
  return withTtlCache(`stock:events:${limit}`, STOCK_CACHE_TTL_MS, () =>
    prisma.stockEvent.findMany({
      where: {
        eventType: { in: ['restock', 'sold_out'] },
        product: { provider: activeProviderWhere },
      },
      take: limit,
      orderBy: { detectedAt: 'desc' },
      include: stockEventInclude,
    }),
  );
}

export async function getRecentOffers(limit = 30) {
  if (!hasDatabase) return [];
  return withTtlCache(`offers:recent:${limit}`, OFFERS_CACHE_TTL_MS, () =>
    prisma.offer.findMany({
      where: {
        source: { in: ['lowendtalk', 'lowendbox', 'lowendspirit'] },
        confidence: { gte: 0.6 },
        isLimitedStock: false,
      },
      orderBy: { postedAt: 'desc' },
      take: limit,
    }),
  );
}

export async function getLimitedOffers(limit = 30) {
  if (!hasDatabase) return [];
  return withTtlCache(`offers:limited:${limit}`, OFFERS_CACHE_TTL_MS, () =>
    prisma.offer.findMany({
      where: {
        confidence: { gte: 0.6 },
        isLimitedStock: true,
      },
      orderBy: { postedAt: 'desc' },
      take: limit,
    }),
  );
}

export type OfferSort = 'newest' | 'price_asc' | 'price_desc';

export interface OfferFilters {
  provider?: string;
  category?: string;
  location?: string;
  region?: string;
  billingCycle?: string;
  ipv4?: boolean;
  limitedOnly?: boolean;
  minPriceCents?: number;
  maxPriceCents?: number;
  query?: string;
  sort?: OfferSort;
}

export interface OfferFilterOptions {
  providers: string[];
  categories: string[];
  locations: string[];
  billingCycles: string[];
}

function offerWhere(filters: OfferFilters): Prisma.OfferWhereInput {
  const hasPriceFilter = filters.minPriceCents !== undefined || filters.maxPriceCents !== undefined;
  const query = filters.query?.trim();

  return {
    confidence: { gte: 0.6 },
    ...(filters.provider ? { provider: filters.provider } : {}),
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.location ? { locations: { has: filters.location } } : {}),
    ...(filters.billingCycle ? { billingCycle: filters.billingCycle } : {}),
    ...(filters.ipv4 === true ? { ipv4: true } : {}),
    ...(filters.limitedOnly ? { isLimitedStock: true } : {}),
    ...(query
      ? {
          OR: [
            { title: { contains: query, mode: 'insensitive' } },
            { provider: { contains: query, mode: 'insensitive' } },
            { body: { contains: query, mode: 'insensitive' } },
          ],
        }
      : {}),
    ...(hasPriceFilter
      ? {
          priceCents: {
            ...(filters.minPriceCents !== undefined ? { gte: filters.minPriceCents } : {}),
            ...(filters.maxPriceCents !== undefined ? { lte: filters.maxPriceCents } : {}),
          },
        }
      : {}),
  };
}

function offerMatchesRegion(
  locations: string[],
  region: string,
): boolean {
  if (locations.length === 0) return region === 'Other';
  return locations.some((location) => resolveRegion(location) === region);
}

function offerOrderBy(sort: OfferSort | undefined): Prisma.OfferOrderByWithRelationInput {
  if (sort === 'price_asc') return { priceCents: { sort: 'asc', nulls: 'last' } };
  if (sort === 'price_desc') return { priceCents: { sort: 'desc', nulls: 'last' } };
  return { postedAt: { sort: 'desc', nulls: 'last' } };
}

const offerListSelect = {
  id: true,
  provider: true,
  title: true,
  body: true,
  locations: true,
  priceCents: true,
  priceText: true,
  currency: true,
  billingCycle: true,
  couponCode: true,
  orderUrl: true,
  threadUrl: true,
  ipv4: true,
  isLimitedStock: true,
  postedAt: true,
} as const;

export type OfferListItem = Prisma.OfferGetPayload<{
  select: typeof offerListSelect;
}>;

export interface PaginatedOffers {
  items: OfferListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

function trimOfferBody<T extends { body: string | null }>(offer: T): T {
  return { ...offer, body: truncateOfferBody(offer.body) };
}

export async function getOffers(filters: OfferFilters = {}, limit = 60): Promise<OfferListItem[]> {
  if (!hasDatabase) return [];

  // Region is derived from free-text locations, so over-fetch then filter in memory.
  const take = filters.region ? Math.max(limit * 5, 200) : limit;
  const rows = await prisma.offer.findMany({
    where: offerWhere(filters),
    select: offerListSelect,
    orderBy: offerOrderBy(filters.sort),
    take,
  });

  const filtered = filters.region
    ? rows.filter((offer) => offerMatchesRegion(offer.locations, filters.region!))
    : rows;
  return filtered.slice(0, limit).map(trimOfferBody);
}

export async function getOffersPage(
  filters: OfferFilters = {},
  options: { page?: number; pageSize?: number } = {},
): Promise<PaginatedOffers> {
  const pageSize = Math.max(1, Math.min(options.pageSize ?? 24, 60));
  const requestedPage = Math.max(1, Math.floor(options.page ?? 1));
  if (!hasDatabase) {
    return { items: [], total: 0, page: 1, pageSize, totalPages: 1 };
  }

  const where = offerWhere(filters);
  const orderBy = offerOrderBy(filters.sort);

  if (filters.region) {
    const rows = await prisma.offer.findMany({
      where,
      select: offerListSelect,
      orderBy,
      take: 300,
    });
    const matched = rows.filter((offer) => offerMatchesRegion(offer.locations, filters.region!));
    const total = matched.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, totalPages);
    const start = (page - 1) * pageSize;
    return {
      items: matched.slice(start, start + pageSize).map(trimOfferBody),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  const total = await prisma.offer.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const rows = await prisma.offer.findMany({
    where,
    select: offerListSelect,
    orderBy,
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  return {
    items: rows.map(trimOfferBody),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function getOfferFilterOptions(): Promise<OfferFilterOptions> {
  if (!hasDatabase) {
    return { providers: [], categories: [], locations: [], billingCycles: [] };
  }

  return withTtlCache('offers:filter-options', FILTER_OPTIONS_CACHE_TTL_MS, async () => {
    const eligible = { confidence: { gte: 0.6 } };
    const [providerRows, categoryRows, locationRows, billingRows] = await Promise.all([
      prisma.offer.findMany({
        where: { ...eligible, provider: { not: null } },
        select: { provider: true },
        distinct: ['provider'],
      }),
      prisma.offer.findMany({
        where: { ...eligible, category: { not: null } },
        select: { category: true },
        distinct: ['category'],
      }),
      prisma.$queryRaw<Array<{ location: string }>>(Prisma.sql`
        SELECT DISTINCT unnest(locations) AS location
        FROM offers
        WHERE confidence >= 0.6
        ORDER BY location ASC
      `),
      prisma.offer.findMany({
        where: { ...eligible, billingCycle: { not: null } },
        select: { billingCycle: true },
        distinct: ['billingCycle'],
      }),
    ]);
    const values = <T>(items: T[]): T[] => [...new Set(items)].sort();

    return {
      providers: values(providerRows.flatMap((offer) => (offer.provider ? [offer.provider] : []))),
      categories: values(categoryRows.flatMap((offer) => (offer.category ? [offer.category] : []))),
      locations: locationRows.map((row) => row.location).filter(Boolean),
      billingCycles: values(
        billingRows.flatMap((offer) => (offer.billingCycle ? [offer.billingCycle] : [])),
      ),
    };
  });
}

export interface ProviderStockSummary {
  id: string;
  slug: string;
  name: string;
  website: string;
  tier: string;
  totalProducts: number;
  /** Live-confirmed in stock (excludes catalog/unknown). */
  inStockCount: number;
  unknownCount: number;
  lastCheckedAt: Date | null;
}

export const getStockSummary = cache(async (): Promise<ProviderStockSummary[]> => {
  if (!hasDatabase) return [];

  return withTtlCache('stock:summary', STOCK_CACHE_TTL_MS, async () => {
    const rows = await prisma.$queryRaw<
      Array<{
        id: string;
        slug: string;
        name: string;
        website: string;
        tier: string;
        totalProducts: bigint;
        inStockCount: bigint;
        unknownCount: bigint;
        lastCheckedAt: Date | null;
      }>
    >(Prisma.sql`
      SELECT
        p.id,
        p.slug,
        p.name,
        p.website,
        p.tier,
        COUNT(pr.id) AS "totalProducts",
        COUNT(pr.id) FILTER (WHERE pr."availabilitySource" <> 'catalog' AND pr."inStock" = true) AS "inStockCount",
        COUNT(pr.id) FILTER (WHERE pr."availabilitySource" = 'catalog') AS "unknownCount",
        MAX(pr."lastCheckedAt") AS "lastCheckedAt"
      FROM providers p
      LEFT JOIN products pr ON pr."providerId" = p.id
      WHERE p."isActive" = true
      GROUP BY p.id, p.slug, p.name, p.website, p.tier
      ORDER BY p.name ASC
    `);

    return rows
      .filter((row) => isActiveProviderSlug(row.slug))
      .map((row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        website: row.website,
        tier: row.tier,
        totalProducts: Number(row.totalProducts),
        inStockCount: Number(row.inStockCount),
        unknownCount: Number(row.unknownCount),
        lastCheckedAt: row.lastCheckedAt,
      }));
  });
});

function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Product Order CTA → relative internal short link (/go/...).
 * Aff+pid stay server-side in affiliate_links.targetUrl.
 */
export function getProductOrderUrl(providerSlug: string, productId: string): string {
  return `/go/${generateShortLinkSlug(providerSlug, productId)}`;
}

/**
 * Provider Official site CTA → /go/{slug} when affiliate is configured,
 * otherwise fall back to a validated provider website URL.
 */
export function getProviderSiteUrl(
  providerSlug: string,
  websiteFallback?: string | null,
): string {
  const slug = resolveAffiliateProviderSlug(providerSlug);
  if (slug) return `/go/${generateShortLinkSlug(slug)}`;
  const trimmed = websiteFallback?.trim();
  return trimmed && isSafeHttpUrl(trimmed) ? trimmed : '#';
}

/**
 * Offer Order CTA: prefer provider-level /go/{slug} when the merchant maps to a
 * configured affiliate. Otherwise omit Order (Source forum link remains).
 */
export function getOfferOrderUrl(
  provider: string | null,
  orderUrl: string | null,
): string | null {
  if (!orderUrl) return null;
  const slug = resolveAffiliateProviderSlug(provider);
  if (!slug) return null;
  return `/go/${generateShortLinkSlug(slug)}`;
}
