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

const PORTAL = 'https://my.solidvps.com';

/**
 * Standing VPS catalogs. Quantity stays on the card when stock is zero.
 * Shared hosting, proxies, and the rotating flash-sale group are omitted:
 * that group removes sold-out SKUs instead of showing a quantity.
 */
const CATEGORIES: readonly Category[] = [
  { slug: 'kvm-budget-linux', location: 'Multiple Locations', category: 'vps', url: `${PORTAL}/store/kvm-budget-linux` },
  { slug: 'solid-cloud-budget', location: 'Multiple Locations', category: 'vps', url: `${PORTAL}/store/solid-cloud-budget` },
  { slug: 'epyc-cloud-vps', location: 'Multiple Locations', category: 'vps', url: `${PORTAL}/store/epyc-cloud-vps` },
  { slug: 'solid-cloud-storage', location: 'Multiple Locations', category: 'storage', url: `${PORTAL}/store/solid-cloud-storage` },
  { slug: 'solid-cloud-nextcloud-vps', location: 'Multiple Locations', category: 'vps', url: `${PORTAL}/store/solid-cloud-nextcloud-vps` },
  { slug: 'macos-vps', location: 'Multiple Locations', category: 'vps', url: `${PORTAL}/store/macos-vps` },
] as const;

type FetchHtml = (provider: string, url: string) => Promise<string>;

function numberFrom(text: string, pattern: RegExp): number {
  const match = text.match(pattern);
  return match ? Number.parseFloat(match[1]!) : 0;
}

function capacityInMb(text: string): number {
  const match = text.match(/(\d+(?:\.\d+)?)\s*(MB|GB)\s*RAM/i);
  if (!match) return 0;
  const value = Number.parseFloat(match[1]!);
  return Math.round(/G/i.test(match[2]!) ? value * 1024 : value);
}

function capacityInGb(text: string): number {
  const match = text.match(/(\d+(?:\.\d+)?)\s*(TB|GB)\s*(?:NVMe|SSD|HDD|Pure)/i);
  if (!match) return 0;
  const value = Number.parseFloat(match[1]!);
  return Math.round(/T/i.test(match[2]!) ? value * 1024 : value);
}

function bandwidthInTb(text: string): number {
  const match = text.match(/(\d+(?:\.\d+)?)\s*(TB|GB)\s*(?:Monthly|Bandwidth|Transfer|@)/i);
  if (!match) return 0;
  const value = Number.parseFloat(match[1]!);
  return /G/i.test(match[2]!) ? value / 1024 : value;
}

function billingCycleFrom(text: string): BillingCycle {
  if (/quarterly/i.test(text)) return 'quarterly';
  if (/semi[- ]?annually/i.test(text)) return 'semi-annually';
  if (/annually|yearly/i.test(text)) return 'annually';
  if (/biennially/i.test(text)) return 'biennially';
  if (/triennially/i.test(text)) return 'triennially';
  return 'monthly';
}

function cardLocation(
  $: cheerio.CheerioAPI,
  card: ReturnType<cheerio.CheerioAPI>,
  fallback: string,
): string {
  let location = fallback;
  card.find('li').each((_, element) => {
    const item = $(element);
    const label = item.clone().children().remove().end().text().replace(/\s+/g, ' ').trim();
    if (!/^location$/i.test(label)) return;
    const value = item.find('.feature-value').first().text().replace(/\s+/g, ' ').trim();
    if (value) location = value;
  });
  return location;
}

export class SolidVpsAdapter implements ProviderAdapter {
  readonly slug = 'solidvps';
  readonly name = 'SolidVPS';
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
          if (seen.has(result.productId)) continue;
          seen.add(result.productId);
          results.push(result);
        }
      } catch (error) {
        failures.push(`${category.slug}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    if (successfulCategories === 0 || results.length === 0) {
      throw new Error(
        `SolidVPS returned no parseable VPS products; ${failures.length}/${CATEGORIES.length} categories failed. `
        + failures.slice(0, 3).join('; '),
      );
    }

    this.warnings = failures;
    return results;
  }

  parse(html: string, category: Category): StockResult[] {
    const $ = cheerio.load(html);
    const results: StockResult[] = [];

    $('.product[id^="product"]').each((_, element) => {
      const card = $(element);
      const numericId = card.attr('id')?.match(/^product(\d+)$/)?.[1];
      const planName = card.find('[id$="-name"]').first().text().replace(/\s+/g, ' ').trim();
      if (!numericId || !planName) return;

      const description = [
        card.find('.product-desc').first().text(),
        card.text(),
      ]
        .map((value) => value.replace(/\s+/g, ' ').trim())
        .find((value) => value.length > 0) ?? '';
      const qtyText = card.find('.qty').first().text().replace(/\s+/g, ' ').trim();
      const quantity = qtyText.match(/(\d+)\s+Available/i) ?? qtyText.match(/(\d+)\s*可用/i);
      const orderButton = card.find('.btn-order-now').first();
      const orderHref = orderButton.attr('href')?.trim() ?? '';
      const priceText = card.find('.price').first().text().replace(/\s+/g, ' ').trim();
      const pricing = card.find('.product-pricing').first().text().replace(/\s+/g, ' ').trim();
      const cores = Math.round(
        numberFrom(description, /(\d+(?:\.\d+)?)\s*(?:dedicated\s+)?(?:cores?|vCPUs?|CPUs?)/i),
      );
      const available = quantity === null ? null : Number.parseInt(quantity[1]!, 10);
      const unavailable =
        /out\s*of\s*stock|sold\s*out|soldout/i.test(description)
        || orderButton.hasClass('disabled')
        || available === 0;

      results.push({
        provider: this.slug,
        productId: `solidvps-${numericId}`,
        planName,
        location: cardLocation($, card, category.location),
        category: category.category,
        cpu: cores > 0 ? `${cores} vCPU${cores === 1 ? '' : 's'}` : 'Unknown',
        ramMb: capacityInMb(description),
        storageGb: capacityInGb(description),
        storageType: /\bNVMe\b/i.test(description) ? 'NVMe' : /\bHDD\b/i.test(description) ? 'HDD' : 'SSD',
        bandwidthTb: bandwidthInTb(description),
        ipv4: /ipv4/i.test(description) || !/no\s*ipv4|nat\s*only/i.test(description),
        ipv6: /ipv6/i.test(description) && !/no\s*ipv6/i.test(description),
        price: Math.round(numberFrom(priceText || pricing, /(\d+(?:\.\d+)?)/) * 100),
        currency: /€|EUR/i.test(priceText) ? 'EUR' : 'USD',
        billingCycle: billingCycleFrom(pricing),
        inStock: !unavailable && orderHref.length > 0,
        orderUrl: orderHref ? new URL(orderHref, PORTAL).href : category.url,
        raw: available === null ? undefined : { available },
      });
    });

    return results;
  }
}
