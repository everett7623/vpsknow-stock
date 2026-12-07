import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://stock.vpsknow.com';
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/go/', '/api/'],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
