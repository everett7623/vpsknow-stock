/**
 * Affiliate 配置文件 - 从 Excel 导入的真实数据
 *
 * 数据来源: 主机与域名服务商短链接汇总-20261117.xlsx
 * 更新时间: 2026-11-17
 */

interface AffiliateConfigBase {
  /** Provider slug */
  provider: string;
  /** Affiliate ID (从原链接中提取) */
  affId: string;
  /** Affiliate 链接模板 (使用 {affId} 和 {pid} 占位符) */
  urlTemplate: string;
  /** 原始 affiliate 链接 (参考) */
  originalUrl?: string;
}

export type AffiliateConfig = AffiliateConfigBase &
  (
    | {
        /** 已确认支持 WHMCS 产品级 PID */
        supportsPid: true;
        /** PID 的可靠来源 */
        pidSource: 'order-url' | 'whmcs-card-id';
        productAffiliate?: never;
      }
    | {
        supportsPid: false;
        pidSource?: never;
        /** 非 WHMCS 系统经实站验证的产品级 affiliate 参数合并规则 */
        productAffiliate?: {
          strategy: 'query-param';
          parameter: string;
          /** Order URL origins that may receive the affiliate query param */
          allowedOrigins: readonly string[];
          /**
           * When the order URL origin is not allowed, fall back to the provider
           * affiliate landing URL so attribution is not dropped entirely.
           */
          fallbackToLanding?: boolean;
        };
      }
  );

/**
 * ✅ 真实 Affiliate 配置 (从 Excel 导入)
 */
export const AFFILIATE_CONFIGS: Record<string, AffiliateConfig> = {
  // ========== S-Tier Providers (补货重点) ==========

  bandwagonhost: {
    provider: 'bandwagonhost',
    affId: '68376',
    urlTemplate: 'https://bandwagonhost.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'order-url',
    originalUrl: 'https://bandwagonhost.com/aff.php?aff=68376',
  },

  dmit: {
    provider: 'dmit',
    affId: '6077',
    urlTemplate: 'https://www.dmit.io/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'order-url',
    originalUrl: 'https://www.dmit.io/aff.php?aff=6077',
  },

  buyvm: {
    provider: 'buyvm',
    affId: '6836',
    urlTemplate: 'https://my.frantech.ca/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'order-url',
    originalUrl: 'https://my.frantech.ca/aff.php?aff=6836',
  },

  spartanhost: {
    provider: 'spartanhost',
    affId: '2459',
    urlTemplate: 'https://billing.spartanhost.net/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'order-url',
    originalUrl: 'https://billing.spartanhost.net/aff.php?aff=2459',
  },

  vmiss: {
    provider: 'vmiss',
    affId: '1922',
    urlTemplate: 'https://app.vmiss.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://app.vmiss.com/aff.php?aff=1922',
  },

  vps: {
    provider: 'vps',
    affId: '723',
    urlTemplate: 'https://vps.hosting/?affid={affId}',
    supportsPid: false,
    productAffiliate: {
      strategy: 'query-param',
      parameter: 'affid',
      allowedOrigins: ['https://vps.hosting'],
    },
    originalUrl: 'https://vps.hosting/?affid=723',
  },

  saltyfish: {
    provider: 'saltyfish',
    affId: '575',
    urlTemplate: 'https://portal.saltyfish.io/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://portal.saltyfish.io/aff.php?aff=575',
  },

  greencloudvps: {
    provider: 'greencloudvps',
    affId: '6807',
    urlTemplate: 'https://greencloudvps.com/billing/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://greencloudvps.com/billing/aff.php?aff=6807',
  },

  // ========== Approved Provider Additions ==========

  hncloud: {
    provider: 'hncloud',
    affId: '7940T0',
    urlTemplate: 'https://www.hncloud.com?k={affId}',
    supportsPid: false,
    productAffiliate: {
      strategy: 'query-param',
      parameter: 'k',
      allowedOrigins: ['https://www.hncloud.com'],
    },
    originalUrl: 'https://www.hncloud.com?k=7940T0',
  },

  neburst: {
    provider: 'neburst',
    affId: '3cvoo',
    urlTemplate: 'https://neburst.com/auth/sign-up/?aff={affId}',
    supportsPid: false,
    productAffiliate: {
      strategy: 'query-param',
      parameter: 'aff',
      allowedOrigins: ['https://neburst.com'],
    },
    originalUrl: 'https://neburst.com/auth/sign-up/?aff=3cvoo',
  },

  bestvm: {
    provider: 'bestvm',
    affId: '225',
    urlTemplate: 'https://bestvm.cloud/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://bestvm.cloud/aff.php?aff=225',
  },

  highendnetwork: {
    provider: 'highendnetwork',
    affId: '68',
    urlTemplate: 'https://billing.highendnetwork.com/aff.php?aff={affId}',
    supportsPid: false,
    originalUrl: 'https://billing.highendnetwork.com/aff.php?aff=68',
  },

  '666clouds': {
    provider: '666clouds',
    affId: '2071',
    urlTemplate: 'https://www.666clouds.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://666clouds.com/aff.php?aff=2071',
  },

  yunyoo: {
    provider: 'yunyoo',
    affId: 'HYWEANDG',
    urlTemplate: 'https://yunyoo.cc/aff/{affId}',
    supportsPid: false,
    productAffiliate: {
      strategy: 'query-param',
      parameter: 'aff',
      allowedOrigins: ['https://yunyoo.cc'],
    },
    originalUrl: 'https://yunyoo.cc/aff/HYWEANDG',
  },

  cloudsilk: {
    provider: 'cloudsilk',
    affId: '688',
    urlTemplate: 'https://cloudsilk.io/aff.php?aff={affId}',
    supportsPid: false,
    productAffiliate: {
      strategy: 'query-param',
      parameter: 'aff',
      allowedOrigins: ['https://cloudsilk.io'],
      fallbackToLanding: true,
    },
    originalUrl: 'https://cloudsilk.io/aff.php?aff=688',
  },

  bytevirt: {
    provider: 'bytevirt',
    affId: '429',
    urlTemplate: 'https://bytevirt.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://bytevirt.com/aff.php?aff=429',
  },

  zorocloud: {
    provider: 'zorocloud',
    affId: '1853',
    urlTemplate: 'https://my.zorocloud.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://my.zorocloud.com/aff.php?aff=1853',
  },

  // ========== A-Tier Providers ==========

  racknerd: {
    provider: 'racknerd',
    affId: '5550',
    urlTemplate: 'https://my.racknerd.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://my.racknerd.com/aff.php?aff=5550',
  },

  clouvider: {
    provider: 'clouvider',
    affId: '543',
    // WHMCS billing portal — product Order links use pid when available.
    urlTemplate: 'https://client.clouvider.net/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://console.clouvider.co.uk/?affid=543',
  },

  liteserver: {
    provider: 'liteserver',
    affId: '771',
    urlTemplate: 'https://clients.liteserver.nl/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://clients.liteserver.nl/aff.php?aff=771',
  },

  crunchbits: {
    provider: 'crunchbits',
    affId: 'PLACEHOLDER', // Excel 中没有 aff 参数
    urlTemplate: 'https://crunchbits.com/',
    supportsPid: false,
    originalUrl: 'https://crunchbits.com/',
  },

  servarica: {
    provider: 'servarica',
    affId: 'PLACEHOLDER', // Excel 中没有 aff 参数
    urlTemplate: 'https://clients.servarica.com/',
    supportsPid: false,
    originalUrl: 'https://clients.servarica.com/index.php',
  },

  evoxt: {
    provider: 'evoxt',
    affId: '994',
    urlTemplate: 'https://console.evoxt.com/aff.php?aff={affId}',
    supportsPid: false,
    productAffiliate: {
      strategy: 'query-param',
      parameter: 'aff',
      allowedOrigins: ['https://console.evoxt.com', 'https://evoxt.com'],
      fallbackToLanding: true,
    },
    originalUrl: 'https://console.evoxt.com/aff.php?aff=994',
  },

  alwyzon: {
    provider: 'alwyzon',
    affId: 'PLACEHOLDER', // Excel 中无数据
    urlTemplate: 'https://www.alwyzon.com/',
    supportsPid: false,
    originalUrl: 'https://www.alwyzon.com/',
  },

  dedirock: {
    provider: 'dedirock',
    affId: '77',
    urlTemplate: 'https://billing.dedirock.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://billing.dedirock.com/aff.php?aff=77',
  },

  onidel: {
    provider: 'onidel',
    affId: '1572199',
    urlTemplate: 'https://onidel.com/?referral={affId}',
    supportsPid: false,
    productAffiliate: {
      strategy: 'query-param',
      parameter: 'referral',
      allowedOrigins: ['https://billing.onidel.com', 'https://onidel.com'],
      fallbackToLanding: true,
    },
    originalUrl: 'https://onidel.com/?referral=1572199',
  },

  bagevm: {
    provider: 'bagevm',
    affId: '10',
    urlTemplate: 'https://www.bagevm.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://www.bagevm.com/aff.php?aff=10',
  },

  // ========== B-Tier Providers ==========

  tierhive: {
    provider: 'tierhive',
    affId: '4FB89FE7369E',
    urlTemplate: 'https://tierhive.com/r/{affId}',
    supportsPid: false,
    productAffiliate: {
      strategy: 'query-param',
      parameter: 'ref',
      // Marketing site uses /r/{code}; billing carts fall back to that landing.
      allowedOrigins: ['https://tierhive.com'],
      fallbackToLanding: true,
    },
    originalUrl: 'https://tierhive.com/r/4FB89FE7369E',
  },

  gullos: {
    provider: 'gullos',
    affId: 'PLACEHOLDER', // Excel 中 Gullo's Hosting 无链接
    urlTemplate: 'https://hosting.gullo.me/',
    supportsPid: false,
    originalUrl: 'https://hosting.gullo.me/',
  },

  webhorizon: {
    provider: 'webhorizon',
    affId: 'PLACEHOLDER', // Excel 中无 aff 参数
    urlTemplate: 'https://my.webhorizon.net/',
    supportsPid: false,
    originalUrl: 'https://my.webhorizon.net/',
  },

  vmrack: {
    provider: 'vmrack',
    affId: '5YrpHKG16xf',
    urlTemplate: 'https://www.vmrack.net/vps?ref_code={affId}',
    supportsPid: false,
    productAffiliate: {
      strategy: 'query-param',
      parameter: 'ref_code',
      allowedOrigins: ['https://www.vmrack.net'],
    },
    originalUrl: 'https://www.vmrack.net/vps?ref_code=5YrpHKG16xf',
  },

  gomami: {
    provider: 'gomami',
    affId: '209',
    urlTemplate: 'https://gomami.io/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://gomami.io/aff.php?aff=209',
  },

  zgocloud: {
    provider: 'zgocloud',
    affId: '488',
    urlTemplate: 'https://clients.zgovps.com/?affid={affId}',
    supportsPid: false,
    productAffiliate: {
      strategy: 'query-param',
      parameter: 'affid',
      allowedOrigins: ['https://clients.zgovps.com'],
    },
    originalUrl: 'https://clients.zgovps.com/?affid=488',
  },

  colocrossing: {
    provider: 'colocrossing',
    affId: '467',
    urlTemplate: 'https://cloud.colocrossing.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://cloud.colocrossing.com/aff.php?aff=467',
  },

  chicagovps: {
    provider: 'chicagovps',
    affId: '2611',
    urlTemplate: 'https://billing.chicagovps.net/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://billing.chicagovps.net/aff.php?aff=2611',
  },

  lightlayer: {
    provider: 'lightlayer',
    affId: '647',
    urlTemplate: 'https://account.lightlayer.net/?affid={affId}',
    supportsPid: false,
    productAffiliate: {
      strategy: 'query-param',
      parameter: 'affid',
      allowedOrigins: ['https://account.lightlayer.net'],
    },
    originalUrl: 'https://account.lightlayer.net/?affid=647',
  },

  speedypage: {
    provider: 'speedypage',
    affId: '405',
    urlTemplate: 'https://my.speedypage.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://my.speedypage.com/aff.php?aff=405',
  },

  alphavps: {
    provider: 'alphavps',
    affId: '756',
    urlTemplate: 'https://alphavps.com/clients/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'order-url',
    originalUrl: 'https://alphavps.com/clients/aff.php?aff=756',
  },

  rfchost: {
    provider: 'rfchost',
    affId: '1054',
    urlTemplate: 'https://my.rfchost.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'order-url',
    originalUrl: 'https://my.rfchost.com/aff.php?aff=1054',
  },

  // Path affiliate. Any product URL falls back to this landing, which sets the
  // cookie and redirects to https://prepaid-host.com/de.
  prepaidhost: {
    provider: 'prepaidhost',
    affId: 'Jensfrank',
    urlTemplate: 'https://prepaid-host.com/a/{affId}',
    supportsPid: false,
    productAffiliate: {
      strategy: 'query-param',
      parameter: 'aff',
      allowedOrigins: [],
      fallbackToLanding: true,
    },
    originalUrl: 'https://prepaid-host.com/a/Jensfrank',
  },

  // ========== T0 WHMCS Expansion ==========

  hostdare: {
    provider: 'hostdare',
    affId: '3792',
    urlTemplate: 'https://bill.hostdare.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://bill.hostdare.com/aff.php?aff=3792',
  },

  akkocloud: {
    provider: 'akkocloud',
    affId: '1710',
    urlTemplate: 'https://www.akkocloud.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'order-url',
    originalUrl: 'https://www.akkocloud.com/aff.php?aff=1710',
  },

  juhost: {
    provider: 'juhost',
    affId: '382',
    urlTemplate: 'https://members.juhost.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://members.juhost.com/aff.php?aff=382',
  },

  digitalvirt: {
    provider: 'digitalvirt',
    affId: '1134',
    urlTemplate: 'https://digitalvirt.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'order-url',
    originalUrl: 'https://digitalvirt.com/aff.php?aff=1134',
  },

  tudcloud: {
    provider: 'tudcloud',
    affId: '530',
    urlTemplate: 'https://billing.tudcloud.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://billing.tudcloud.com/aff.php?aff=530',
  },

  orangevps: {
    provider: 'orangevps',
    affId: '372',
    urlTemplate: 'https://portal.orangevps.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://portal.orangevps.com/aff.php?aff=372',
  },

  kuroit: {
    provider: 'kuroit',
    affId: '397',
    urlTemplate: 'https://my.kuroit.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://my.kuroit.com/aff.php?aff=397',
  },

  // ========== Reviewed WHMCS Expansion (2026-12) ==========

  yinnet: {
    provider: 'yinnet',
    affId: '351',
    urlTemplate: 'https://www.yin-net.com/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://www.yin-net.com/aff.php?aff=351',
  },

  haruka: {
    provider: 'haruka',
    affId: '51',
    urlTemplate: 'https://billing.haruka.cloud/aff.php?aff={affId}&pid={pid}',
    supportsPid: true,
    pidSource: 'whmcs-card-id',
    originalUrl: 'https://billing.haruka.cloud/aff.php?aff=51',
  },
};

/**
 * 生成 affiliate 链接
 * @param providerSlug Provider slug
 * @param whmcsPid WHMCS 产品 ID (数字字符串,如 "95")
 * @returns 完整的 affiliate 链接
 */
export function generateAffiliateUrl(providerSlug: string, whmcsPid?: string | null): string {
  const config = AFFILIATE_CONFIGS[providerSlug];

  if (!config) {
    console.warn(`No affiliate config for provider: ${providerSlug}`);
    return '#';
  }

  if (config.affId === 'PLACEHOLDER') {
    console.warn(`Affiliate ID not configured for provider: ${providerSlug}`);
    return config.urlTemplate;
  }

  let url = config.urlTemplate.replace('{affId}', config.affId);

  // 如果支持 PID 且提供了 whmcsPid,则添加 WHMCS PID
  if (config.supportsPid && whmcsPid) {
    url = url.replace('{pid}', whmcsPid);
  } else {
    // 移除未使用的 {pid} 占位符
    url = url.replace('&pid={pid}', '').replace('?pid={pid}', '');
  }

  return url;
}

/**
 * 仅为明确支持 WHMCS PID 的 provider 提取产品 ID。
 */
export function extractWhmcsPid(
  providerSlug: string,
  orderUrl: string,
  productId: string,
): string | null {
  const config = AFFILIATE_CONFIGS[providerSlug];
  if (!config?.supportsPid) return null;

  try {
    const pid = new URL(orderUrl).searchParams.get('pid');
    if (pid && /^\d+$/.test(pid)) return pid;
  } catch {
    // URL 无效时继续检查 adapter 的外部产品 ID。
  }

  if (config.pidSource !== 'whmcs-card-id') return null;
  return productId.match(/(?:^|[-_])(\d+)$/)?.[1] ?? null;
}

/**
 * 生成产品级目标链接。只有经过验证的映射才会合并 affiliate 参数。
 */
export function buildProductAffiliateUrl(
  providerSlug: string,
  orderUrl: string,
  whmcsPid?: string | null,
): string {
  const config = AFFILIATE_CONFIGS[providerSlug];
  if (!config) return orderUrl;

  if (config.supportsPid && whmcsPid) {
    return generateAffiliateUrl(providerSlug, whmcsPid);
  }

  if (config.productAffiliate?.strategy === 'query-param') {
    try {
      const url = new URL(orderUrl);
      if (config.productAffiliate.allowedOrigins.includes(url.origin)) {
        url.searchParams.set(config.productAffiliate.parameter, config.affId);
        return url.href;
      }
      if (config.productAffiliate.fallbackToLanding && config.affId !== 'PLACEHOLDER') {
        return generateAffiliateUrl(providerSlug);
      }
      return orderUrl;
    } catch {
      if (config.productAffiliate.fallbackToLanding && config.affId !== 'PLACEHOLDER') {
        return generateAffiliateUrl(providerSlug);
      }
      return orderUrl;
    }
  }

  return orderUrl;
}

/** Public stock site origin used for internal /go short links. */
export const STOCK_SITE_ORIGIN = 'https://stock.vpsknow.com';

const PROVIDER_NAME_ALIASES: Record<string, string> = {
  bwh: 'bandwagonhost',
  bandwagon: 'bandwagonhost',
  thebandwagonhost: 'bandwagonhost',
  greencloud: 'greencloudvps',
  zgovps: 'zgocloud',
  zgo: 'zgocloud',
  ccs: 'colocrossing',
  speedy: 'speedypage',
  vps: 'vps',
  cloudsilk: 'cloudsilk',
  bytevirt: 'bytevirt',
  prepaidhost: 'prepaidhost',
  prepaid: 'prepaidhost',
  alphavps: 'alphavps',
  rfchost: 'rfchost',
  hostdare: 'hostdare',
  akko: 'akkocloud',
  akkocloud: 'akkocloud',
  juhost: 'juhost',
  digitalvirt: 'digitalvirt',
  cmivps: 'tudcloud',
  tudcloud: 'tudcloud',
  orangevps: 'orangevps',
  kuroit: 'kuroit',
  yinnet: 'yinnet',
  haruka: 'haruka',
  harukanetwork: 'haruka',
  harukacloud: 'haruka',
};

/**
 * 生成短链接 slug (用于 /go/:slug)
 * @param providerSlug Provider slug
 * @param productId 可选的产品 ID
 * @returns 短链接 slug
 */
export function generateShortLinkSlug(providerSlug: string, productId?: string): string {
  const cleanProvider = providerSlug
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  if (productId) {
    const normalizedProductId = productId
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase();
    const providerPrefix = `${cleanProvider}-`;

    // Adapter 的 productId 可能已包含 provider 前缀，避免生成 provider-provider-product。
    return normalizedProductId.startsWith(providerPrefix)
      ? normalizedProductId
      : `${cleanProvider}-${normalizedProductId}`;
  }
  // Provider 级别: provider (例: buyvm)
  return cleanProvider;
}

/**
 * Build an internal short-link URL: https://stock.vpsknow.com/go/{slug}
 */
export function buildStockGoUrl(providerSlug: string, productId?: string): string {
  return `${STOCK_SITE_ORIGIN}/go/${generateShortLinkSlug(providerSlug, productId)}`;
}

/**
 * Map a free-text provider name (e.g. LET offer author) to a configured affiliate slug.
 */
export function resolveAffiliateProviderSlug(
  providerName: string | null | undefined,
): string | null {
  if (!providerName?.trim()) return null;

  const raw = providerName.trim().toLowerCase();
  if (AFFILIATE_CONFIGS[raw]) return raw;

  const compact = raw.replace(/[^a-z0-9]/g, '');
  const aliased = PROVIDER_NAME_ALIASES[compact];
  if (aliased && AFFILIATE_CONFIGS[aliased]) return aliased;

  for (const slug of Object.keys(AFFILIATE_CONFIGS)) {
    if (slug.replace(/[^a-z0-9]/g, '') === compact) return slug;
  }

  return null;
}

/**
 * 获取配置的 provider 数量
 */
export function getConfiguredProvidersCount(): number {
  return Object.keys(AFFILIATE_CONFIGS).filter(
    (key) => AFFILIATE_CONFIGS[key]?.affId !== 'PLACEHOLDER',
  ).length;
}

/**
 * 获取未配置的 provider 列表
 */
export function getUnconfiguredProviders(): string[] {
  return Object.keys(AFFILIATE_CONFIGS).filter(
    (key) => AFFILIATE_CONFIGS[key]?.affId === 'PLACEHOLDER',
  );
}
