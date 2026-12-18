/**
 * Single source of truth for the active monitoring allowlist.
 * Seed `isActive`, worker check intervals, and bot subscribe list must all derive from this.
 */
export const MONITORED_PROVIDERS = [
  { slug: 'bandwagonhost', name: 'BandwagonHost', intervalMs: 90_000 },
  { slug: 'dmit', name: 'DMIT', intervalMs: 120_000 },
  { slug: 'buyvm', name: 'BuyVM', intervalMs: 90_000 },
  { slug: 'greencloudvps', name: 'GreenCloudVPS', intervalMs: 180_000 },
  { slug: 'spartanhost', name: 'SpartanHost', intervalMs: 150_000 },
  // vmiss: hidden from site/CF scrape; restocks ingested from public TG preview into our channel.
  { slug: 'vps', name: 'V.PS', intervalMs: 300_000 },
  { slug: 'saltyfish', name: 'SaltyFish', intervalMs: 300_000 },
  { slug: 'racknerd', name: 'RackNerd', intervalMs: 180_000 },
  { slug: 'liteserver', name: 'LiteServer', intervalMs: 180_000 },
  { slug: 'dedirock', name: 'DediRock', intervalMs: 180_000 },
  { slug: 'evoxt', name: 'Evoxt', intervalMs: 300_000 },
  { slug: 'bagevm', name: 'BageVM', intervalMs: 180_000 },
  { slug: 'gomami', name: 'GoMami', intervalMs: 300_000 },
  { slug: 'colocrossing', name: 'ColoCrossing', intervalMs: 300_000 },
  { slug: 'chicagovps', name: 'ChicagoVPS', intervalMs: 300_000 },
  { slug: 'lightlayer', name: 'LightLayer', intervalMs: 300_000 },
  { slug: 'speedypage', name: 'SpeedyPage', intervalMs: 300_000 },
  { slug: 'bestvm', name: 'BestVM', intervalMs: 300_000 },
  { slug: 'neburst', name: 'Neburst', intervalMs: 300_000 },
  { slug: '666clouds', name: '666Clouds', intervalMs: 300_000 },
  { slug: 'yunyoo', name: 'YUNYOO', intervalMs: 300_000 },
  { slug: 'cloudsilk', name: 'CloudSilk', intervalMs: 300_000 },
  { slug: 'bytevirt', name: 'ByteVirt', intervalMs: 300_000 },
  { slug: 'zorocloud', name: 'ZoroCloud', intervalMs: 300_000 },
  { slug: 'rfchost', name: 'RfcHost', intervalMs: 180_000 },
  // T0 WHMCS expansion (verified live without CF challenge)
  { slug: 'hostdare', name: 'HostDare', intervalMs: 180_000 },
  { slug: 'akkocloud', name: 'AkkoCloud', intervalMs: 180_000 },
  { slug: 'juhost', name: 'Juhost', intervalMs: 180_000 },
  { slug: 'digitalvirt', name: 'DigitalVirt', intervalMs: 180_000 },
  { slug: 'tudcloud', name: 'Tudcloud', intervalMs: 180_000 },
  { slug: 'orangevps', name: 'OrangeVPS', intervalMs: 180_000 },
  // Re-enabled after /pricing __NUXT_DATA__ parser rewrite (2026-12)
  { slug: 'vmrack', name: 'VMRack', intervalMs: 300_000 },
  // Reviewed WHMCS expansion (2026-12)
  { slug: 'yinnet', name: 'Yinnet', intervalMs: 180_000 },
  // CF-blocked WHMCS providers (affiliate links active for Offers; stock scrape needs proxy):
  // haruka: Cloudflare challenge on billing.haruka.cloud (adapter ready; set HARUKA_PROXY_URL to activate).
  // alphavps: Cloudflare challenge on alphavps.com/clients (set ALPHAVPS_PROXY_URL once adapter added).
  // kuroit: Cloudflare security verification on my.kuroit.com (set KUROIT_PROXY_URL once adapter added).
  // Deferred to future plan (see docs/TASKS.md "Deferred Providers — Future Plan"):
  // alwyzon: migrated to HostBill SPA (/cart/virtual-servers/) + affiliate ID still PLACEHOLDER.
  // clouvider: client.clouvider.net WHMCS store no longer resolves; needs console/public API check.
  // onidel: billing.onidel.com WHMCS store no longer resolves; migrated to custom cloud.onidel.com.
  // hncloud: activity_2026summer.html promo expired (redirects to /Promotions); needs dynamic promo discovery.
  // crunchbits: acquired / shut down — do not monitor.
  // lisahost: average reputation — do not monitor.
  // solidvps: not monitored. Affiliate sheet says wait until a paid account unlocks an aff link.
  // zgocloud: removed from monitoring (poor reputation); adapter/seed record kept inactive.
] as const;

export type MonitoredProviderSlug = (typeof MONITORED_PROVIDERS)[number]['slug'];

export const ACTIVE_PROVIDER_SLUGS: readonly MonitoredProviderSlug[] = MONITORED_PROVIDERS.map(
  (provider) => provider.slug,
);

/** Bot subscribe keyboard entries: `[slug, displayName]`. */
export const MONITORED_PROVIDER_ENTRIES: ReadonlyArray<
  readonly [MonitoredProviderSlug, string]
> = MONITORED_PROVIDERS.map((provider) => [provider.slug, provider.name]);

export function isActiveProviderSlug(slug: string): slug is MonitoredProviderSlug {
  return ACTIVE_PROVIDER_SLUGS.includes(slug as MonitoredProviderSlug);
}
