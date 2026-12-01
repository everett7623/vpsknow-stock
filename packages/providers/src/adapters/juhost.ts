import * as cheerio from 'cheerio';
import type { BillingCycle, ProductCategory } from '@vpsknow/shared';
import { fetchProviderHtml } from '../http.js';
import type { ProviderAdapter, StockResult } from '../types.js';

interface Category {
  slug: string;
  location: string;
  category: ProductCategory;
  url: string;
}

const PORTAL = 'https://members.juhost.com';
const CATEGORIES: readonly Category[] = [
  {
    slug: 'hkntvm',
    location: 'Hong Kong',
    category: 'vps',
    url: `${PORTAL}/store/hkntvm?language=english`,
  },
  {
    slug: 'hkds',
    location: 'Hong Kong',
    category: 'dedicated',
    url: `${PORTAL}/store/hkds?language=english`,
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
  if (/quarterly|季繳/i.test(text)) return 'quarterly';
  if (/semi[- ]?annually|半年/i.test(text)) return 'semi-annually';
  if (/annually|yearly|年繳/i.test(text)) return 'annually';
  if (/biennially/i.test(text)) return 'biennially';
  if (/triennially/i.test(text)) return 'triennially';
  return 'monthly';
}

export class JuhostAdapter implements ProviderAdapter {
  readonly slug = 'juhost';
  readonly name = 'Juhost';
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
        `Juhost returned no parseable products; ${failures.length}/${CATEGORIES.length} categories failed. ` +
          failures.slice(0, 3).join('; '),
      );
    }

    this.warnings = failures;
    return results;
  }

  parse(html: string, category: Category): StockResult[] {
    const $ = cheerio.load(html);
    const results: StockResult[] = [];

    $('.product').each((_, element) => {
      const card = $(element);
      const numericId = card.attr('id')?.match(/product(\d+)/)?.[1];
      const planName = card
        .find('[id$="-name"], header span, h3, h4')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();
      if (!numericId || !planName) return;

      const description = (card.find('.product-desc').first().text() || card.text())
        .replace(/\s+/g, ' ')
        .trim();
      const quantityText = card.find('.qty').text().trim();
      const quantity = quantityText.match(/(\d+)\s+(?:Available|可用)/i);
      const orderBtn = card
        .find('.btn-order-now, footer a[href*="/store/"], footer a[href*="cart.php"]')
        .first();
      const orderHref = orderBtn.attr('href')?.trim() ?? '';
      const outOfStock =
        /out\s*of\s*stock|sold\s*out|缺貨|售罄/i.test(card.text()) ||
        orderBtn.hasClass('disabled') ||
        (quantity !== null && Number.parseInt(quantity[1]!, 10) === 0);
      const inStock = !outOfStock && orderHref.length > 0;

      const pricing = card.find('.product-pricing').first().text().replace(/\s+/g, ' ').trim();
      const priceText = card
        .find('.product-pricing .price')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();

      const cores = Math.round(
        numberFrom(description, /(\d+)\s*Cores?\s*CPU/i) ||
          numberFrom(description, /(\d+)\s*(?:vCPU|vCores?|Cores?)/i),
      );
      const ramGb = numberFrom(description, /(\d+(?:\.\d+)?)\s*GB\s*(?:ECC\s*)?RAM/i);
      const ramMb =
        ramGb > 0
          ? Math.round(ramGb * 1024)
          : Math.round(numberFrom(description, /(\d+)\s*MB\s*RAM/i));

      const storageMatch = description.match(
        /(\d+(?:\.\d+)?)\s*(GB|TB)\s*(?:NVMe|SSD|HDD|DISK|Storage)/i,
      );
      const storageAmount = storageMatch?.[1] ? Number.parseFloat(storageMatch[1]) : 0;
      const storageGb =
        storageMatch?.[2]?.toUpperCase() === 'TB'
          ? Math.round(storageAmount * 1024)
          : Math.round(storageAmount);

      const unmetered = /unlimited|unmetered/i.test(`${planName} ${description}`);
      const bwTbDirect = unmetered
        ? 0
        : numberFrom(description, /(\d+(?:\.\d+)?)\s*TB\s*(?:\/Month|BW|Bandwidth)/i);
      const bwGb = unmetered
        ? 0
        : numberFrom(description, /(\d+(?:\.\d+)?)\s*GB\s*\/Month/i);
      const bandwidthTb =
        bwTbDirect > 0 ? bwTbDirect : bwGb > 0 ? Number((bwGb / 1000).toFixed(2)) : 0;
      const portMatch = description.match(/(\d+(?:\.\d+)?\s*(?:Gbps|Mbps))/i);
      const lineType = /china\s*optimized/i.test(planName)
        ? 'China Optimized'
        : /bgp/i.test(planName)
          ? 'Global BGP'
          : undefined;

      results.push({
        provider: this.slug,
        productId: `juhost-${numericId}`,
        planName,
        location: category.location,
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
        currency: 'USD',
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
