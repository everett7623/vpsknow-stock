import * as cheerio from 'cheerio';
import { currencyPrefix, type BillingCycle, type ProductCategory } from '@vpsknow/shared';
import { assertRssParseResult, loadRssDocument } from './rss.js';

export interface LetDiscussion {
  discussionId: string;
  title: string;
  author: string;
  postedAt: Date;
  url: string;
  contentHtml?: string;
}

export interface ParsedLetOffer {
  provider: string | null;
  title: string;
  body: string;
  category: ProductCategory | null;
  locations: string[];
  priceCents: number | null;
  priceAmount: number | null;
  priceText: string | null;
  currency: string | null;
  billingCycle: BillingCycle | null;
  couponCode: string | null;
  orderUrl: string | null;
  ipv4: boolean | null;
  isLimitedStock: boolean;
  isRecurring: boolean;
  isPreorder: boolean;
  confidence: number;
}

interface ParsedPrice {
  priceCents: number;
  priceAmount: number;
  priceText: string;
  currency: string;
  billingCycle: BillingCycle | null;
}

const PRICE_PATTERN =
  /(?:(US\s*\$|USD|CA\s*\$|C\s*\$|CAD|A\s*\$|AUD|NZ\s*\$|NZD|HK\s*\$|HKD|SG\s*\$|SGD|CN\s*[¥￥]|CNY|RMB|\$|EUR|€|GBP|£|JP\s*¥|JPY|[¥￥])\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(US\s*\$|USD|CA\s*\$|C\s*\$|CAD|A\s*\$|AUD|NZ\s*\$|NZD|HK\s*\$|HKD|SG\s*\$|SGD|CN\s*[¥￥]|CNY|RMB|\$|EUR|€|GBP|£|JP\s*¥|JPY|[¥￥]))(?![A-Za-z0-9])(?:\s*(?:\/|per\s+)?\s*(hourly|hour|hr|monthly|month|mo|quarterly|quarter|semi-annually|semiannually|annually|annual|yearly|year|yr|biennially|biennial|triennially|triennial))?/gi;

const CITY_LOCATION_PATTERNS: ReadonlyArray<readonly [string, RegExp]> = [
  ['Los Angeles', /\b(?:Los Angeles|LAX)\b/i],
  ['New York', /\b(?:New York(?: City)?|NYC)\b/i],
  ['Las Vegas', /\bLas Vegas\b/i],
  ['Dallas', /\bDallas\b/i],
  ['Houston', /\bHouston\b/i],
  ['Miami', /\bMiami\b/i],
  ['Atlanta', /\bAtlanta\b/i],
  ['Chicago', /\bChicago\b/i],
  ['Seattle', /\bSeattle\b/i],
  ['San Jose', /\bSan Jose\b/i],
  ['San Francisco', /\bSan Francisco\b/i],
  ['Phoenix', /\bPhoenix\b/i],
  ['Buffalo', /\bBuffalo\b/i],
  ['Ashburn', /\bAshburn\b/i],
  ['Salt Lake City', /\bSalt Lake City\b/i],
  ['Toronto', /\bToronto\b/i],
  ['Amsterdam', /\bAmsterdam\b/i],
  ['Frankfurt', /\bFrankfurt\b/i],
  ['Falkenstein', /\bFalkenstein\b/i],
  ['Nuremberg', /\bNuremberg\b/i],
  ['Zurich', /\bZurich\b/i],
  ['London', /\bLondon\b/i],
  ['Paris', /\bParis\b/i],
  ['Strasbourg', /\bStrasbourg\b/i],
  ['Helsinki', /\bHelsinki\b/i],
  ['Warsaw', /\bWarsaw\b/i],
  ['Vienna', /\bVienna\b/i],
  ['Madrid', /\bMadrid\b/i],
  ['Milan', /\bMilan\b/i],
  ['Tokyo', /\bTokyo\b/i],
  ['Osaka', /\bOsaka\b/i],
  ['Singapore', /\bSingapore\b/i],
  ['Hong Kong', /\bHong Kong\b/i],
  ['Taipei', /\bTaipei\b/i],
  ['Seoul', /\bSeoul\b/i],
  ['Sydney', /\bSydney\b/i],
  ['Hanoi', /\bHanoi\b/i],
  ['Ho Chi Minh City', /\bHo Chi Minh(?: City)?\b/i],
];

const REGION_LOCATION_PATTERNS: ReadonlyArray<readonly [string, RegExp]> = [
  ['US', /\b(?:US|USA|United States)\b/],
  ['EU', /\b(?:EU|Europe)\b/],
  ['UK', /\b(?:UK|United Kingdom)\b/],
  ['Germany', /\bGermany\b/i],
  ['Netherlands', /\bNetherlands\b/i],
  ['Japan', /\bJapan\b/i],
  ['Canada', /\bCanada\b/i],
  ['Australia', /\bAustralia\b/i],
  ['Taiwan', /\bTaiwan\b/i],
  ['South Korea', /\b(?:South )?Korea\b/i],
  ['France', /\bFrance\b/i],
  ['Switzerland', /\bSwitzerland\b/i],
  ['Poland', /\bPoland\b/i],
  ['Finland', /\bFinland\b/i],
];

function discussionIdFromUrl(url: string): string | null {
  return url.match(/\/discussion\/(\d+)/i)?.[1] ?? null;
}

function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function parseBillingCycle(value: string): BillingCycle | null {
  const normalized = value.toLowerCase();
  if (/\b(hour|hourly|hr)\b/.test(normalized)) return 'hourly';
  if (/\b(month|monthly|mo)\b/.test(normalized)) return 'monthly';
  if (/\b(quarter|quarterly)\b/.test(normalized)) return 'quarterly';
  if (/\b(semi-annually|semiannually)\b/.test(normalized)) return 'semi-annually';
  if (/\b(biennially|biennial)\b/.test(normalized)) return 'biennially';
  if (/\b(triennially|triennial)\b/.test(normalized)) return 'triennially';
  if (/\b(year|yearly|annual|annually|yr)\b/.test(normalized)) return 'annually';
  return null;
}

function parseCategory(value: string): ProductCategory | null {
  const candidates: Array<{ category: ProductCategory; index: number; priority: number }> = [
    { category: 'nat_vps', index: value.search(/\bnat\s*vps\b/i), priority: 0 },
    { category: 'vps', index: value.search(/\b(vds|vps|kvm)\b/i), priority: 1 },
    { category: 'dedicated', index: value.search(/\bdedicated\b/i), priority: 2 },
    { category: 'storage', index: value.search(/\bstorage\b/i), priority: 3 },
  ];

  return (
    candidates
      .filter((candidate) => candidate.index >= 0)
      .sort((left, right) => left.index - right.index || left.priority - right.priority)[0]
      ?.category ?? null
  );
}

function currencyFromToken(token: string): string {
  const normalized = token.replace(/\s+/g, '').toUpperCase();
  if (normalized === 'EUR' || token === '€') return 'EUR';
  if (normalized === 'GBP' || token === '£') return 'GBP';
  if (normalized === 'CAD' || normalized === 'CA$' || normalized === 'C$') return 'CAD';
  if (normalized === 'AUD' || normalized === 'A$') return 'AUD';
  if (normalized === 'NZD' || normalized === 'NZ$') return 'NZD';
  if (normalized === 'HKD' || normalized === 'HK$') return 'HKD';
  if (normalized === 'SGD' || normalized === 'SG$' || normalized === 'S$') return 'SGD';
  if (normalized === 'JPY' || normalized === 'JP¥') return 'JPY';
  if (
    normalized === 'CNY'
    || normalized === 'RMB'
    || normalized === 'CN¥'
    || normalized === 'CN￥'
    || token === '¥'
    || token === '￥'
  ) return 'CNY';
  return 'USD';
}

function formatPriceText(currency: string, amount: string): string {
  return `${currencyPrefix(currency)}${amount.replace(',', '.')}`;
}

function parsePrice(value: string): ParsedPrice | null {
  PRICE_PATTERN.lastIndex = 0;

  for (const match of value.matchAll(PRICE_PATTERN)) {
    const index = match.index;
    const amount = match[2] || match[3];
    const currencyToken = match[1] || match[4];
    if (index === undefined || !amount || !currencyToken) continue;

    const before = value.slice(Math.max(0, index - 48), index);
    const after = value.slice(index + match[0].length, index + match[0].length + 48);
    if (/\b(credits?|prizes?|refund|money[ -]?back)\b/i.test(after)) continue;
    if (/\b(giveaway|prize)\s*[:=-]?\s*$/i.test(before)) continue;
    if (/\b(regular\s+price|was)\s*[:=-]?\s*$/i.test(before)) continue;
    if (/^\s*(?:->|→)/.test(after)) continue;
    if (/\b(optional|additional)\b/i.test(before) && /\bfee\b/i.test(after)) continue;

    const numericPrice = Number.parseFloat(amount.replace(',', '.'));
    if (!Number.isFinite(numericPrice)) continue;

    const currency = currencyFromToken(currencyToken);
    return {
      priceCents: Math.round(numericPrice * 100),
      priceAmount: numericPrice,
      priceText: formatPriceText(currency, amount),
      currency,
      billingCycle: match[5]
        ? parseBillingCycle(match[5])
        : parseBillingCycle(after) ?? parseBillingCycle(before),
    };
  }

  return null;
}

function matchLocationPatterns(
  value: string,
  patterns: ReadonlyArray<readonly [string, RegExp]>,
): string[] {
  return patterns
    .map(([location, pattern]) => {
      const match = pattern.exec(value);
      return match?.index === undefined ? null : { location, index: match.index };
    })
    .filter((entry): entry is { location: string; index: number } => entry !== null)
    .sort((left, right) => left.index - right.index)
    .map((entry) => entry.location);
}

function parseLocations(value: string): string[] {
  const cities = matchLocationPatterns(value, CITY_LOCATION_PATTERNS);
  if (cities.length > 0) return cities;
  return matchLocationPatterns(value, REGION_LOCATION_PATTERNS);
}

/**
 * Titles like "Zurich $8.32/mo recurring or Frankfurt $7.28 first month"
 * must not collapse into a single unlabeled price + one location.
 */
function dualExamplePriceText(title: string): string | null {
  const segments = title.split(/\bor\b/i);
  if (segments.length < 2) return null;

  const parts: string[] = [];
  for (const segment of segments) {
    const locations = parseLocations(segment);
    const price = parsePrice(segment);
    if (!locations.length || !price) continue;

    const qualifier = /\brecurring\b/i.test(segment)
      ? ' recurring'
      : /\bfirst\s+(?:month|period)\b/i.test(segment)
        ? ' first month'
        : price.billingCycle
          ? ` ${price.billingCycle}`
          : '';
    parts.push(`${price.priceText} ${locations[0]}${qualifier}`);
  }

  return parts.length >= 2 ? parts.join('; ') : null;
}

function normalizeExternalUrl(href: string | null): string | null {
  if (!href) return null;

  try {
    const url = new URL(href, 'https://lowendtalk.com');
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

export function parseLetRss(xml: string): LetDiscussion[] {
  const $ = loadRssDocument(xml, 'LowEndTalk');
  const discussions: LetDiscussion[] = [];
  const itemCount = $('item').length;

  $('item').each((_, item) => {
    const title = normalizeText($(item).find('title').first().text());
    const url = normalizeText(
      $(item).find('link').first().text() || $(item).find('guid').first().text(),
    );
    const author = normalizeText($(item).find('dc\\:creator, creator, author').first().text());
    const postedAt = new Date(normalizeText($(item).find('pubDate, date').first().text()));
    const discussionId = discussionIdFromUrl(url);
    const contentHtml = $(item).find('description').first().text().trim();

    if (!discussionId || !title || !url || Number.isNaN(postedAt.getTime())) return;

    discussions.push({
      discussionId,
      title,
      author,
      postedAt,
      url,
      ...(contentHtml ? { contentHtml } : {}),
    });
  });

  assertRssParseResult('LowEndTalk', itemCount, discussions.length);
  return discussions;
}

export function parseLetListing(html: string, discoveredAt: Date): LetDiscussion[] {
  const $ = cheerio.load(html);
  const discussions = new Map<string, LetDiscussion>();

  $('a[href*="/discussion/"]').each((_, link) => {
    const href = $(link).attr('href');
    const title = normalizeText($(link).text());
    if (!href || !title) return;

    const url = new URL(href, 'https://lowendtalk.com').href;
    const discussionId = discussionIdFromUrl(url);
    if (!discussionId || discussions.has(discussionId)) return;

    discussions.set(discussionId, {
      discussionId,
      title,
      author: '',
      postedAt: discoveredAt,
      url,
    });
  });

  return [...discussions.values()];
}

export function parseLetOffer(title: string, html: string, author: string): ParsedLetOffer {
  const $ = cheerio.load(html);
  const firstPost = $('article, .Message, .message, .Item-Body').first();
  const contentRoot = firstPost.length > 0 ? firstPost : $('body');
  const body = normalizeText(contentRoot.text() || $.text());
  const combined = `${title} ${body}`;
  const parsedPrice = parsePrice(title) ?? parsePrice(body);
  const labeledDualPrice = dualExamplePriceText(title);
  const orderHref =
    contentRoot
      .find('a[href]')
      .filter((_, link) => {
        const linkText = normalizeText($(link).text());
        const href = $(link).attr('href') || '';
        return /\b(order|cart|checkout|buy now)\b/i.test(`${linkText} ${href}`);
      })
      .first()
      .attr('href') ?? null;
  const orderUrl = normalizeExternalUrl(orderHref);
  const locations = parseLocations(combined);
  const couponMatch = combined.match(
    /(?:coupon(?:\s+code)?|promo(?:tion)?\s*code)\s*[:=-]?\s*([A-Z0-9-]{3,})/i,
  );
  const category = parseCategory(combined);
  const detectedAuthor = normalizeText(
    contentRoot.closest('.Item, article, li').find('.Username').first().text(),
  );
  const provider = normalizeText(author) || detectedAuthor || null;
  const confidence =
    [provider, category, parsedPrice?.priceCents, parsedPrice?.billingCycle, orderUrl].filter(
      (value) => value !== null && value !== undefined,
    ).length / 5;
  const ipv4 = /\b(?:no\s+ipv4|without\s+ipv4|ipv6[\s-]+only)\b/i.test(combined)
    ? false
    : /\b(?:dedicated\s+ipv4|ipv4\s*(?:included|available|[:=-]\s*(?:yes|[1-9]))|[1-9]\s*(?:x\s*)?ipv4)\b/i.test(
          combined,
        )
      ? true
      : null;

  return {
    provider,
    title,
    body,
    category,
    locations,
    priceCents: parsedPrice?.priceCents ?? null,
    priceAmount: parsedPrice?.priceAmount ?? null,
    priceText: labeledDualPrice ?? parsedPrice?.priceText ?? null,
    currency: parsedPrice?.currency ?? null,
    billingCycle: labeledDualPrice ? null : (parsedPrice?.billingCycle ?? null),
    couponCode: couponMatch?.[1] ?? null,
    orderUrl,
    ipv4,
    isLimitedStock: /\b(limited|flash|restock|stock)\b/i.test(combined),
    isRecurring: /\b(recurring|renewal)\b/i.test(combined),
    isPreorder: /\b(pre[ -]?order)\b/i.test(combined),
    confidence,
  };
}
