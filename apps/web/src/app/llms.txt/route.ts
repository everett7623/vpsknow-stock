import { getStockSummary } from '@/lib/data';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://stock.vpsknow.com';
  const providers = await getStockSummary();
  const totalPlans = providers.reduce((sum, p) => sum + p.totalProducts, 0);
  const totalInStock = providers.reduce((sum, p) => sum + p.inStockCount, 0);

  const providerLines =
    providers.length > 0
      ? providers.map(
          (provider) =>
            `- [${provider.name}](${siteUrl}/provider/${provider.slug}): ${provider.inStockCount}/${provider.totalProducts} plans in stock (Tier ${provider.tier})`,
        )
      : ['- Live provider directory is available at ' + `${siteUrl}/providers`];

  const body = [
    '# VPSKnow Stock',
    '',
    '> Real-time VPS restock monitoring and LowEndTalk / LowEndBox / LowEndSpirit offer aggregation platform.',
    '',
    '## Overview',
    `- Website: ${siteUrl}`,
    `- Monitored Active Providers: ${providers.length}`,
    `- Tracked Plans: ${totalPlans} (${totalInStock} currently confirmed in stock)`,
    '- Methodology: Automated stock checks every 90–300 seconds with >=2 consecutive in-stock confirmations before triggering restock alerts and a 60-minute per-plan cooldown to eliminate false positives.',
    '- Telegram Restock & Offers Channel: https://t.me/vpsknow_offers',
    '- Telegram Subscription Bot: https://t.me/vpsknow_stock_bot',
    '',
    '## Key Pages',
    `- [Home — Live Summary & Recent Restocks](${siteUrl}/)`,
    `- [Stock Monitor — Filterable Inventory Table](${siteUrl}/providers)`,
    `- [VPS Offers — Aggregated Deals & Promo Codes](${siteUrl}/offers)`,
    `- [Sitemap](${siteUrl}/sitemap.xml)`,
    '',
    '## Monitored Providers',
    ...providerLines,
    '',
  ].join('\n');

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
    },
  });
}
