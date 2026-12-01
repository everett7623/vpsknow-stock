import * as cheerio from 'cheerio';
import type { BillingCycle, ProductCategory } from '@vpsknow/shared';
import { fetchProviderHtml } from '../http.js';
import type { ProviderAdapter, StockResult } from '../types.js';

interface Category {
  slug: string;
  location: string;
  url: string;
  category?: ProductCategory;
}

const PORTAL = 'https://clients.liteserver.nl';
const CATEGORIES: readonly Category[] = [
  { slug: 'nvme-ssd-vps', location: 'Dronten', category: 'vps', url: `${PORTAL}/index.php?rp=/store/nvme-ssd-vps` },
  { slug: 'hdd-storage-vps', location: 'Dronten', category: 'storage', url: `${PORTAL}/index.php?rp=/store/hdd-storage-vps` },
  { slug: 'virtual-dedicated-server', location: 'Dronten', category: 'vds', url: `${PORTAL}/index.php?rp=/store/virtual-dedicated-server` },
  { slug: 'black-friday-deals-2026', location: 'Dronten', category: 'vps', url: `${PORTAL}/index.php?rp=/store/black-friday-deals-2026` },
] as const;

type FetchHtml = (provider: string, url: string) => Promise<string>;

function parseEuropeanNumber(raw: string): number {
  const normalized = raw.replace(/\s+/g, '');
  // Handle European format like "8,00" or "1.200,50" as well as standard "8.00"
  if (/^\d{1,3}(?:\.\d{3})*,\d+$/.test(normalized)) {
    return Number.parseFloat(normalized.replace(/\./g, '').replace(',', '.'));
  }
  if (/^\d+,\d+$/.test(normalized)) {
    return Number.parseFloat(normalized.replace(',', '.'));
  }
  return Number.parseFloat(normalized.replace(/,/g, ''));
}

function numberFrom(text: string, pattern: RegExp): number {
  const match = text.match(pattern);
  if (!match?.[1]) return 0;
  const parsed = parseEuropeanNumber(match[1]);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseBillingCycle(text: string): BillingCycle {
  if (/quarterly/i.test(text)) return 'quarterly';
  if (/semi[- ]?annually/i.test(text)) return 'semi-annually';
  if (/annually|yearly/i.test(text)) return 'annually';
  if (/biennially/i.test(text)) return 'biennially';
  if (/triennially/i.test(text)) return 'triennially';
  return 'monthly';
}

export class LiteServerAdapter implements ProviderAdapter {
  readonly slug = 'liteserver';
  readonly name = 'LiteServer';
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
        `LiteServer returned no parseable products; ${failures.length}/${CATEGORIES.length} categories failed. ` +
          failures.slice(0, 3).join('; '),
      );
    }

    this.warnings = failures;
    return results;
  }

  parse(html: string, category: Category): StockResult[] {
    const $ = cheerio.load(html);
    const results: StockResult[] = [];
    const resolvedCategory: ProductCategory =
      category.category ?? (/storage/i.test(category.slug) ? 'storage' : 'vps');

    // Support both Lagom WHMCS (.package[id^="product"]) and standard WHMCS (.product).
    const lagomCards = $('.package[id^="product"]');
    const cards = lagomCards.length > 0 ? lagomCards : $('.product');

    cards.each((_, element) => {
      const card = $(element);
      const numericId = card.attr('id')?.match(/product(\d+)/)?.[1];
      const planName =
        card.find('[id$="-name"], .package-title, h3, h4').first().text().replace(/\s+/g, ' ').trim();
      if (!numericId || !planName) return;

      const description = (
        card.find('.package-content, .product-desc').first().text() || card.text()
      )
        .replace(/\s+/g, ' ')
        .trim();

      const quantityText = card.find('.qty, .package-qty').text().trim();
      const quantity = quantityText.match(/(\d+)\s+Available/i);
      const orderBtn = card
        .find('.btn-order-now, .package-actions a[href*="store/"], .package-actions a[href*="cart.php"], a[href*="a=add"]')
        .first();
      const orderHref = orderBtn.attr('href')?.trim() ?? '';
      const outOfStock =
        /out\s*of\s*stock|sold\s*out/i.test(card.text()) ||
        orderBtn.hasClass('disabled') ||
        (quantity !== null && Number.parseInt(quantity[1]!, 10) === 0);
      const inStock = !outOfStock && orderHref.length > 0;

      const pricing = card
        .find('.package-price, .product-pricing')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();
      const priceText = card
        .find('.price-amount, .product-pricing .price')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();

      const ramGb =
        numberFrom(description, /RAM\s*[:;]?\s*(\d+(?:[.,]\d+)?)\s*GB/i) ||
        numberFrom(description, /(\d+(?:[.,]\d+)?)\s*GB\s+RAM/i);
      const ramMbDirect =
        ramGb > 0
          ? 0
          : numberFrom(description, /RAM\s*[:;]?\s*(\d+(?:[.,]\d+)?)\s*MB/i) ||
            numberFrom(description, /(\d+(?:[.,]\d+)?)\s*MB\s+RAM/i);

      const storageMatch =
        description.match(/Storage\s*[:;]?\s*(\d+(?:[.,]\d+)?)\s*(GB|TB)/i) ??
        description.match(/(\d+(?:[.,]\d+)?)\s*(GB|TB)\s+(?:NVMe|SSD|HDD|Storage)/i);
      const storageAmount = storageMatch?.[1] ? parseEuropeanNumber(storageMatch[1]) : 0;
      const storageUnit = storageMatch?.[2]?.toUpperCase();

      const cores = Math.round(
        numberFrom(description, /CPU(?:\s+Cores?)?\s*[:;]?\s*(\d+(?:[.,]\d+)?)/i) ||
          numberFrom(description, /(\d+(?:[.,]\d+)?)x?\s*(?:vCPU|vCores?|Cores?)/i),
      );
      const unmetered = /unmetered|unlimited/i.test(description);
      const bwTb = unmetered
        ? 0
        : numberFrom(description, /Bandwidth\s*[:;]?\s*(\d+(?:[.,]\d+)?)\s*TB/i) ||
          numberFrom(description, /(\d+(?:[.,]\d+)?)\s*TB\s+(?:BW|Bandwidth|Transfer)/i);
      const portMatch = description.match(/(\d+(?:\.\d+)?\s*(?:Gbps|Gbit|Mbps))/i);

      results.push({
        provider: this.slug,
        productId: `liteserver-${numericId}`,
        planName,
        location: category.location,
        category: resolvedCategory,
        cpu: cores > 0 ? `${cores} vCPU${cores === 1 ? '' : 's'}` : 'Unknown',
        ramMb: ramGb > 0 ? Math.round(ramGb * 1024) : Math.round(ramMbDirect),
        storageGb:
          storageUnit === 'TB' ? Math.round(storageAmount * 1024) : Math.round(storageAmount),
        storageType: /\bNVMe\b/i.test(description)
          ? 'NVMe'
          : /\bSSD\b/i.test(description)
            ? 'SSD'
            : 'HDD',
        bandwidthTb: bwTb,
        ipv4: /ipv4/i.test(description) || !/no\s*ipv4|ipv6\s*only/i.test(description),
        ipv6: /ipv6/i.test(description),
        price: Math.round(numberFrom(priceText || pricing, /(\d+(?:[.,]\d+)?)/) * 100),
        currency: 'EUR',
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
