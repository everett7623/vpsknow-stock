import type { MetadataRoute } from 'next';
import { prisma } from '@vpsknow/database';
import { ACTIVE_PROVIDER_SLUGS } from '@vpsknow/shared';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://stock.vpsknow.com';
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const hasDatabase = Boolean(process.env.DATABASE_URL);
  const providers = hasDatabase
    ? await prisma.provider.findMany({
        where: {
          isActive: true,
          slug: { in: [...ACTIVE_PROVIDER_SLUGS] as string[] },
        },
        orderBy: { name: 'asc' },
        select: {
          slug: true,
          updatedAt: true,
          products: {
            select: {
              productId: true,
              updatedAt: true,
            },
          },
        },
      })
    : [];

  const dynamicRoutes: MetadataRoute.Sitemap = providers.flatMap((provider) => [
    {
      url: `${siteUrl}/provider/${provider.slug}`,
      lastModified: provider.updatedAt,
      changeFrequency: 'hourly',
      priority: 0.8,
    },
    ...provider.products.map((product) => ({
      url: `${siteUrl}/provider/${provider.slug}/${encodeURIComponent(product.productId)}`,
      lastModified: product.updatedAt,
      changeFrequency: 'hourly' as const,
      priority: 0.7,
    })),
  ]);

  return [
    { url: siteUrl, changeFrequency: 'hourly', priority: 1 },
    { url: `${siteUrl}/providers`, changeFrequency: 'hourly', priority: 0.9 },
    { url: `${siteUrl}/offers`, changeFrequency: 'hourly', priority: 0.9 },
    ...dynamicRoutes,
  ];
}
