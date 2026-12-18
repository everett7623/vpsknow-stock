import * as cheerio from 'cheerio';
import { detectOptimizedLine, type BillingCycle, type ProductCategory } from '@vpsknow/shared';
import { fetchProviderHtml } from '../http.js';
import type { ProviderAdapter, StockResult } from '../types.js';

interface Category {
  slug: string;
  location: string;
  category: ProductCategory;
  url: string;
}

const PORTAL = 'https://billing.haruka.cloud';
const CATEGORIES: readonly Category[] = [
  {
    slug: 'hongkong',
    location: 'Hong Kong',
    category: 'vps',
    url: `${PORTAL}/index.php?rp=/store/hongkong&language=english`,
  },
  {
    slug: 'tokyo-jp',
    location: 'Tokyo',
    category: 'vps',
    url: `${PORTAL}/index.php?rp=/store/tokyo-jp&language=english`,
  },
  {
    slug: 'united-states',
    location: 'Los Angeles',
    category: 'vps',
    url: `${PORTAL}/index.php?rp=/store/united-states&language=english`,
  },
  {
    slug: 'united-kingdom',
    location: 'London',
    category: 'vps',
    url: `${PORTAL}/index.php?rp=/store/united-kingdom&language=english`,
  },
] as const;

type FetchHtml = (provider: string, url: string) => Promise<string>;

function numberFrom(text: string, pattern: RegExp): number {
  const match = text.match(pattern);
  if (!match?.[1]) return 0;
  const parsed = Number.parseFloat(match[1].replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseBillingCycle(text: string): BillingCycle {
  if (/quarterly|季付|季繳/i.test(text)) return 'quarterly';
  if (/semi[- ]?annually|半年/i.test(text)) return 'semi-annually';
  if (/annually|yearly|年付|年繳/i.test(text)) return 'annually';
  if (/biennially|两年|兩年/i.test(text)) return 'biennially';
  if (/triennially|三年/i.test(text)) return 'triennially';
  return 'monthly';
}

function inferLocation(planName: string, description: string, fallback: string): string {
  const text = `${planName} ${description}`;
  if (/coventry|\bcvt\b|考文垂/i.test(text)) return 'Coventry';
  if (/london|伦敦/i.test(text)) return 'London';
  if (/los\s*angeles|\blax\b|洛杉矶/i.test(text)) return 'Los Angeles';
  if (/tokyo|\btyo\b|东京/i.test(text)) return 'Tokyo';
  if (/hong\s*kong|\bhkg\b|香港/i.test(text)) return 'Hong Kong';
  return fallback;
}

export class HarukaAdapter implements ProviderAdapter {
  readonly slug = 'haruka';
  readonly name = 'Haruka Network';
  warnings: readonly string[] = [];

  constructor(private readonly fetchHtml: FetchHtml = fetchProviderHtml) {}

  async check(): Promise<StockResult[]> {
    const results: StockResult[] = [];
    const seen = new Set<string>();
    const failures: string[] = [];
    let successfulCategories = 0;
    this.warnings = [];

    for (const category of CATEGORIES) {
      try {
        const html = await this.fetchHtml(this.name, category.url);
        const parsed = this.parse(html, category);
        if (parsed.length === 0) throw new Error('no parseable products');
        successfulCategories++;

        for (const result of parsed) {
          if (!seen.has(result.productId)) {
            seen.add(result.productId);
            results.push(result);
          }
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failures.push(`${category.slug}: ${message}`);
      }
    }

    if (successfulCategories === 0 || results.length === 0) {
      throw new Error(
        `Haruka Network returned no parseable products; ${failures.length}/${CATEGORIES.length} categories failed. ` +
          failures.slice(0, 3).join('; '),
      );
    }

    this.warnings = failures;
    return results;
  }

  parse(html: string, category: Category): StockResult[] {
    const $ = cheerio.load(html);
    const results: StockResult[] = [];

    $('.product, .package').each((_, element) => {
      const card = $(element);
      const orderBtn = card
        .find('.btn-order-now, .package-actions a, footer a[href*="/store/"], footer a[href*="cart.php"]')
        .first();
      const orderHref = orderBtn.attr('href')?.trim() ?? '';
      const pidFromHref = orderHref.match(/[?&]pid=(\d+)/i)?.[1];
      const numericId = pidFromHref ?? card.attr('id')?.match(/product(\d+)/)?.[1];

      const planName = card
        .find('[id$="-name"], .package-title, header span, header h2, h3, h4')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();
      if (!numericId || !planName) return;

      const description = (
        card.find('.product-desc, .package-content').first().text() || card.text()
      )
        .replace(/\s+/g, ' ')
        .trim();
      const quantityText = card.find('.qty, .package-qty').text().trim();
      const quantity = quantityText.match(/(\d+)\s*(?:Available|可用)/i);
      const outOfStock =
        /out\s*of\s*stock|sold\s*out|缺货|缺貨|售罄/i.test(card.text()) ||
        orderBtn.hasClass('disabled') ||
        (quantity !== null && Number.parseInt(quantity[1]!, 10) === 0);
      const inStock = !outOfStock && orderHref.length > 0;

      const pricing = card
        .find('.product-pricing, .package-price')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();
      const priceText = card
        .find('.product-pricing .price, .package-price .price-amount')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();

      const cores = Math.round(
        numberFrom(description, /(\d+)\s*v?CPU(?:\s*Cores?)?/i) ||
          numberFrom(description, /(\d+)\s*(?:vCores?|Cores?|核)/i),
      );
      const ramGb =
        numberFrom(description, /(\d+(?:\.\d+)?)\s*GB\s*(?:DDR\d\s*)?(?:ECC\s*)?RAM/i) ||
        numberFrom(description, /(?:内存|內存|RAM)[：:]\s*(\d+(?:\.\d+)?)\s*GB/i);
      const ramMb =
        ramGb > 0
          ? Math.round(ramGb * 1024)
          : Math.round(
              numberFrom(description, /(\d+)\s*MB\s*RAM/i) ||
                numberFrom(description, /(?:内存|內存|RAM)[：:]\s*(\d+)\s*MB/i),
            );

      const storageMatch =
        description.match(/(\d+(?:\.\d+)?)\s*(GB|TB)\s*(?:NVMe\s*SSD|NVMe|SSD|HDD|RAID|Disk|Storage)/i) ||
        description.match(/(?:硬盘|硬盤|存储|Disk|Storage)[：:]\s*(\d+(?:\.\d+)?)\s*(GB|TB)/i);
      const storageAmount = storageMatch?.[1] ? Number.parseFloat(storageMatch[1]) : 0;
      const storageGb =
        storageMatch?.[2]?.toUpperCase() === 'TB'
          ? Math.round(storageAmount * 1024)
          : Math.round(storageAmount);

      const unmetered = /unlimited|unmetered|不限流量|无限/i.test(`${planName} ${description}`);
      const bwTbDirect = unmetered
        ? 0
        : numberFrom(description, /(\d+(?:\.\d+)?)\s*TB\s*(?:Bandwidth|Transfer|Traffic|\/Month|双向|单向)/i) ||
          numberFrom(description, /(?:流量|Bandwidth|Transfer)[：:]\s*(\d+(?:\.\d+)?)\s*TB/i);
      const bwGb = unmetered
        ? 0
        : numberFrom(description, /(\d+(?:\.\d+)?)\s*GB\s*(?:Bandwidth|Transfer|Traffic|\/Month|双向|单向)/i) ||
          numberFrom(description, /(?:流量|Bandwidth|Transfer)[：:]\s*(\d+(?:\.\d+)?)\s*GB/i);
      const bandwidthTb =
        bwTbDirect > 0 ? bwTbDirect : bwGb > 0 ? Number((bwGb / 1000).toFixed(2)) : 0;

      const portMatch = description.match(/(\d+(?:\.\d+)?\s*(?:Gbps|Mbps))/i);
      const lineType = detectOptimizedLine(`${planName} ${description}`);
      const currency = /CNY|RMB|￥|¥/i.test(priceText || pricing)
        ? 'CNY'
        : /GBP|£/i.test(priceText || pricing)
          ? 'GBP'
          : /EUR|€/i.test(priceText || pricing)
            ? 'EUR'
            : 'USD';

      results.push({
        provider: this.slug,
        productId: `haruka-${numericId}`,
        planName,
        location: inferLocation(planName, description, category.location),
        category: category.category,
        cpu: cores > 0 ? `${cores} vCPU${cores === 1 ? '' : 's'}` : 'Unknown',
        ramMb,
        storageGb,
        storageType: /\bNVMe\b/i.test(description)
          ? 'NVMe'
          : /\bHDD\b/i.test(description)
            ? 'HDD'
            : 'SSD',
        bandwidthTb,
        ...(lineType ? { lineType } : {}),
        ipv4: /ipv4/i.test(description) || !/no\s*ipv4|ipv6\s*only/i.test(description),
        ipv6: /ipv6/i.test(description),
        price: Math.round(numberFrom(priceText || pricing, /(\d+(?:\.\d+)?)/) * 100),
        currency,
        billingCycle: parseBillingCycle(pricing),
        inStock,
        orderUrl: orderHref ? new URL(orderHref, PORTAL).href : category.url,
        ...(unmetered || portMatch
          ? {
              displaySpecs: {
                ...(unmetered ? { bandwidth: 'Unmetered' } : {}),
                ...(portMatch ? { port: portMatch[1]!.replace(/\s+/g, '') } : {}),
              },
            }
          : {}),
      });
    });

    return results;
  }
}
