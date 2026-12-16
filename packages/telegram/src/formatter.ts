import type { StockResult } from '@vpsknow/providers';
import {
  MONITORED_PROVIDERS,
  allowedOfferSourceUrl,
  currencyPrefix,
} from '@vpsknow/shared';
import { extractOfferSpecs } from './offer-specs.js';

const TELEGRAM_TEXT_LIMIT = 4096;

const PROVIDER_DISPLAY_NAMES = new Map<string, string>([
  ...MONITORED_PROVIDERS.map((p) => [p.slug.toLowerCase(), p.name] as const),
  ['vmiss', 'VMISS'],
]);

function displayProviderName(provider: string): string {
  return PROVIDER_DISPLAY_NAMES.get(provider.trim().toLowerCase()) ?? provider;
}

function truncateTelegramText(text: string, maxLength = TELEGRAM_TEXT_LIMIT): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1)}…`;
}

const HTML_MESSAGE_FOOTER = [
  '🌐 <a href="https://stock.vpsknow.com">补货监控站</a> | 📢 <a href="https://t.me/vpsknow_offers">补货频道</a> | 🤖 <a href="https://t.me/vpsknow_stock_bot">订阅机器人</a>',
];

const PLAIN_MESSAGE_FOOTER = [
  '🌐 stock.vpsknow.com | 📢 @vpsknow_offers',
  '🤖 订阅机器人：@vpsknow_stock_bot',
];

function hashtag(value: string): string | null {
  const normalized = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9\u4e00-\u9fff]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (!normalized) return null;
  return `#${/^\d/.test(normalized) ? `_${normalized}` : normalized}`;
}

function messageTags(values: readonly string[]): string {
  const tags = values
    .map(hashtag)
    .filter((tag): tag is string => tag !== null)
    .filter(
      (tag, index, all) =>
        all.findIndex((item) => item.toLowerCase() === tag.toLowerCase()) === index,
    );
  return tags.join(' ');
}

function singleLocationTag(locations: string): string | null {
  const value = locations.trim();
  if (!value || /^not specified$/i.test(value) || value.length > 32 || /[,;/|]/.test(value)) {
    return null;
  }
  return value;
}

function formatRam(ramMb: number): string {
  if (ramMb <= 0) return '?';
  if (ramMb >= 1024) {
    const gb = ramMb / 1024;
    return Number.isInteger(gb) ? `${gb}GB` : `${Number(gb.toFixed(1))}GB`;
  }
  return `${ramMb}MB`;
}

function billingCycleLabel(cycle: StockResult['billingCycle']): string {
  switch (cycle) {
    case 'monthly':
      return '月付';
    case 'quarterly':
      return '季付';
    case 'semi-annually':
      return '半年付';
    case 'annually':
      return '年付';
    case 'biennially':
      return '两年付';
    case 'triennially':
      return '三年付';
    default:
      return cycle;
  }
}

function formatPrice(result: StockResult): string {
  const amount = `${currencyPrefix(result.currency)}${(result.price / 100).toFixed(2)}`;
  return `${billingCycleLabel(result.billingCycle)} ${amount}`;
}

function formatCompactBandwidth(result: StockResult): string | null {
  const label = result.displaySpecs?.bandwidth?.trim();
  if (label) {
    if (/^(?:unmetered|unlimited)$/i.test(label)) return '无限流量';
    return label;
  }
  if (result.bandwidthTb >= 100) return '无限流量';
  if (result.bandwidthTb >= 1) return `${result.bandwidthTb}TB`;
  if (result.bandwidthTb > 0) return `${Math.round(result.bandwidthTb * 1000)}GB`;
  return null;
}

function formatCompactSpecs(result: StockResult): string {
  const display = result.displaySpecs;
  const storage = display?.storage ?? `${result.storageGb}GB-${result.storageType || 'SSD'}`;
  const bandwidth = formatCompactBandwidth(result);
  const port = display?.port;
  const parts = [result.cpu.replace(/\s+/g, ''), formatRam(result.ramMb), storage];
  if (port) parts.push(port);
  if (bandwidth) parts.push(bandwidth);
  return parts.join(' / ');
}

/** Format a Date as Beijing wall-clock time for Telegram copy. */
export function formatBeijingTime(detectedAt: Date): string {
  if (Number.isNaN(detectedAt.getTime())) {
    throw new Error('detectedAt must be a valid date');
  }

  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(detectedAt);

  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';

  return `${get('year')}/${get('month')}/${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function escapeHtmlAttr(url: string): string {
  return escapeHtml(url).replaceAll('"', '&quot;');
}

function offerSourceLabel(url: string): string {
  if (/lowendtalk\.com/i.test(url)) return 'LowEndTalk';
  if (/lowendbox\.com/i.test(url)) return 'LowEndBox';
  if (/lowendspirit\.com/i.test(url)) return 'LowEndSpirit';
  return '原帖';
}

function formatOfferPriceLine(price: string, billing: string): string {
  const cleanPrice = price.trim();
  if (!cleanPrice || /^price unavailable$/i.test(cleanPrice)) {
    return '见原帖';
  }
  if (!billing || billing === '见原帖') {
    return `${cleanPrice} 起`;
  }
  return `${cleanPrice}/${billing}起`;
}

/**
 * 格式化补货通知消息（HTML，纯中文）
 */
export function formatRestockMessage(
  result: StockResult,
  shortUrl?: string,
  detectedAt: Date = new Date(),
): string {
  const providerName = displayProviderName(result.provider);
  const orderLink = shortUrl || result.orderUrl || '';
  const detectedAtText = formatBeijingTime(detectedAt);
  const tags = messageTags(['补货', providerName, result.location, result.category]);
  const line = result.lineType?.trim();
  const safeOrderHtml = orderLink
    ? `🔗 <a href="${escapeHtmlAttr(orderLink)}">立即购买</a>`
    : '🔗 购买链接暂缺';

  return truncateTelegramText(
    [
      `🟢 <b>补货 · ${escapeHtml(providerName)}</b>`,
      '',
      `📦 <b>${escapeHtml(result.planName)}</b>`,
      ...(line ? [`• 线路：${escapeHtml(line)}`] : []),
      `• 机房：${escapeHtml(result.location)}`,
      `• 配置：${escapeHtml(formatCompactSpecs(result))}`,
      `• 价格：<b>${escapeHtml(formatPrice(result))}</b>`,
      '• 状态：有货',
      ...(result.ipv4 === false ? ['• IPv4：无'] : []),
      safeOrderHtml,
      '',
      `⏱ 北京时间 ${detectedAtText}`,
      escapeHtml(tags),
      ...HTML_MESSAGE_FOOTER,
    ].join('\n'),
  );
}

/**
 * Build an HTML sold-out edit payload that strikes through the original restock text.
 */
export function formatSoldOutEditMessage(originalContent: string): string {
  const plainText = originalContent
    .replace(/<[^>]+>/g, '')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&');
  const stripped = plainText
    .replace(/^🟢 补货/, '🔴 已售罄')
    .replace('• 状态：有货', '• 状态：已售罄');

  const escaped = escapeHtml(stripped);
  const maxInnerLength = TELEGRAM_TEXT_LIMIT - '<s></s>'.length;
  const safeBody =
    escaped.length > maxInnerLength
      ? `${escaped.slice(0, Math.max(0, maxInnerLength - 1)).replace(/&[^;]*$/, '')}…`
      : escaped;

  return `<s>${safeBody}</s>`;
}

export function formatOfferMessage(opts: {
  provider: string;
  title: string;
  locations: string;
  price: string;
  category: string;
  billing: string;
  postedAt: string;
  couponCode: string | null;
  /** Forum Source URL — only LowEndTalk / LowEndBox / LowEndSpirit are shown */
  originalUrl: string;
  /** Merchant order URL when the post includes one */
  orderUrl?: string | null;
  /** Optional raw post body used to extract fuller VPS specs */
  body?: string | null;
  /** Optional explicit compact specs override */
  specs?: string | null;
}): string {
  const locationTag = singleLocationTag(opts.locations);
  const tags = messageTags([
    '优惠',
    opts.provider,
    opts.category,
    ...(locationTag ? [locationTag] : []),
  ]);
  const orderUrl = opts.orderUrl?.trim() || null;
  const sourceUrl = allowedOfferSourceUrl(opts.originalUrl);
  const locationsText =
    !opts.locations.trim() || /^not specified$/i.test(opts.locations.trim())
      ? '未注明'
      : opts.locations.trim();
  const billing =
    /^(mo|month|monthly)$/i.test(opts.billing)
      ? '月'
      : /^(yr|year|annually|annual)$/i.test(opts.billing)
        ? '年'
        : /^(quarter|quarterly)$/i.test(opts.billing)
          ? '季'
          : /^(6 months|semi[- ]?annually)$/i.test(opts.billing)
            ? '半年'
            : /^(2 years|biennially)$/i.test(opts.billing)
              ? '两年'
              : /^(3 years|triennially)$/i.test(opts.billing)
                ? '三年'
                : /^(hour|hourly)$/i.test(opts.billing)
                  ? '小时'
                  : /^see original$/i.test(opts.billing)
                    ? '见原帖'
                    : opts.billing;
  const priceLine = formatOfferPriceLine(opts.price, billing);
  const actionLinks = [
    ...(orderUrl ? [`<a href="${escapeHtmlAttr(orderUrl)}">立即购买</a>`] : []),
    ...(sourceUrl ? [`<a href="${escapeHtmlAttr(sourceUrl)}">查看原帖（${offerSourceLabel(sourceUrl)}）</a>`] : []),
  ];

  const specsText = opts.specs?.trim() || extractOfferSpecs(opts.title, opts.body);

  return truncateTelegramText(
    [
      `🔥 <b>新优惠 · ${escapeHtml(opts.provider)}</b>`,
      '',
      `<b>${escapeHtml(opts.title)}</b>`,
      `• 机房：${escapeHtml(locationsText)}`,
      ...(specsText ? [`• 配置：${escapeHtml(specsText)}`] : []),
      `• 价格：<b>${escapeHtml(priceLine)}</b>`,
      `• 类型：${escapeHtml(opts.category)}`,
      ...(opts.couponCode ? [`• 优惠码：<code>${escapeHtml(opts.couponCode)}</code>`] : []),
      `• 发布：${escapeHtml(opts.postedAt)}`,
      ...(actionLinks.length > 0 ? ['', `🔗 ${actionLinks.join(' · ')}`] : []),
      '',
      escapeHtml(tags),
      ...HTML_MESSAGE_FOOTER,
    ].join('\n'),
  );
}

export type DigestProductLine = {
  provider: string;
  planName: string;
  location: string;
  lineType?: string | null;
  specs: string;
  price: string;
  orderUrl: string;
};

/**
 * Provider-grouped daily in-stock digest (Chinese).
 */
export function formatDailyStockDigest(
  products: readonly DigestProductLine[],
  generatedAt: Date = new Date(),
): string {
  const time = formatBeijingTime(generatedAt);
  const byProvider = new Map<string, DigestProductLine[]>();
  for (const product of products) {
    const list = byProvider.get(product.provider) ?? [];
    list.push(product);
    byProvider.set(product.provider, list);
  }

  const sections: string[] = [
    `💻 每日有货汇总`,
    `北京时间 ${time}`,
    `有货：${products.length}`,
  ];

  for (const [provider, items] of [...byProvider.entries()].sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    sections.push('');
    sections.push(`—— ${provider}（${items.length}）——`);
    for (const item of items.slice(0, 12)) {
      sections.push(`📦 ${item.planName}`);
      if (item.lineType) sections.push(`• 线路：${item.lineType}`);
      sections.push(`• 机房：${item.location}`);
      sections.push(`• 配置：${item.specs}`);
      sections.push(`• 价格：${item.price}`);
      sections.push(`• 状态：有货`);
      sections.push(`🔗 购买：${item.orderUrl}`);
      sections.push('');
    }
    if (items.length > 12) {
      sections.push(`…另有 ${items.length - 12} 个套餐，详见网站`);
      sections.push('');
    }
  }

  sections.push(...PLAIN_MESSAGE_FOOTER);
  return sections.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd();
}
