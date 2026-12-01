import * as cheerio from 'cheerio';
import type { BillingCycle, ProductCategory } from '@vpsknow/shared';
import { fetchProviderHtml } from '../http.js';
import type { ProviderAdapter, StockResult } from '../types.js';

interface Category {
  slug: string;
  location: string;
  lineType?: string;
  category?: ProductCategory;
  url: string;
}

const PORTAL = 'https://bill.hostdare.com';
const CATEGORIES: readonly Category[] = [
  {
    slug: 'premium-china-optimized-nvme-kvm',
    location: 'Los Angeles',
    lineType: 'CN2 GIA',
    url: `${PORTAL}/store/premium-china-optimized-nvme-kvm`,
  },
  {
    slug: 'premium-china-optimized-amd-kvm-vps-usa',
    location: 'Los Angeles',
    lineType: 'CN2 GIA',
    url: `${PORTAL}/store/premium-china-optimized-amd-kvm-vps-usa`,
  },
  {
    slug: 'premium-china-optimized-kvm-vps',
    location: 'Los Angeles',
    lineType: 'CN2 GIA',
    url: `${PORTAL}/store/premium-china-optimized-kvm-vps`,
  },
  {
    slug: 'premium-japan-kvm-vps',
    location: 'Tokyo',
    lineType: 'China Optimized',
    url: `${PORTAL}/store/premium-japan-kvm-vps`,
  },
  {
    slug: 'cheap-amd-nvme-kvm-vps-la-usa',
    location: 'Los Angeles',
    url: `${PORTAL}/store/cheap-amd-nvme-kvm-vps-la-usa`,
  },
  {
    slug: 'los-angeles-ssd-kvm',
    location: 'Los Angeles',
    url: `${PORTAL}/store/los-angeles-ssd-kvm`,
  },
  {
    slug: 'los-angeles-kvm-vps',
    location: 'Los Angeles',
    url: `${PORTAL}/store/los-angeles-kvm-vps`,
  },
  {
    slug: 'cheap-nvme-kvm-vps-japan',
    location: 'Tokyo',
    url: `${PORTAL}/store/cheap-nvme-kvm-vps-japan`,
  },
  {
    slug: 'bg-ssd-kvm',
    location: 'Sofia',
    url: `${PORTAL}/store/bg-ssd-kvm`,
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
  if (/quarterly/i.test(text)) return 'quarterly';
  if (/semi[- ]?annually/i.test(text)) return 'semi-annually';
  if (/annually|yearly/i.test(text)) return 'annually';
  if (/biennially/i.test(text)) return 'biennially';
  if (/triennially/i.test(text)) return 'triennially';
  return 'monthly';
}

export class HostDareAdapter implements ProviderAdapter {
  readonly slug = 'hostdare';
  readonly name = 'HostDare';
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
        `HostDare returned no parseable products; ${failures.length}/${CATEGORIES.length} categories failed. ` +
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
      const quantity = quantityText.match(/(\d+)\s+Available/i);
      const orderBtn = card
        .find('.btn-order-now, footer a[href*="/store/"], footer a[href*="cart.php"]')
        .first();
      const orderHref = orderBtn.attr('href')?.trim() ?? '';
      const outOfStock =
        /out\s*of\s*stock|sold\s*out/i.test(card.text()) ||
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
        numberFrom(description, /(\d+)\s*v?CPU(?:\s*Cores?)?/i) ||
          numberFrom(description, /(\d+)\s*(?:vCores?|Cores?)/i),
      );
      const ramGb = numberFrom(description, /(\d+(?:\.\d+)?)\s*GB\s+RAM/i);
      const ramMb =
        ramGb > 0
          ? Math.round(ramGb * 1024)
          : Math.round(numberFrom(description, /(\d+)\s*MB\s+RAM/i));

      const storageMatch = description.match(
        /(\d+(?:\.\d+)?)\s*(GB|TB)\s+(?:NVMe\s*SSD|NVMe|SSD|HDD|RAID|Storage)/i,
      );
      const storageAmount = storageMatch?.[1] ? Number.parseFloat(storageMatch[1]) : 0;
      const storageGb =
        storageMatch?.[2]?.toUpperCase() === 'TB'
          ? Math.round(storageAmount * 1024)
          : Math.round(storageAmount);

      const bwTbDirect = numberFrom(
        description,
        /(\d+(?:\.\d+)?)\s*TB\s*(?:Bandwidth|Transfer|Traffic)/i,
      );
      const bwGb = numberFrom(
        description,
        /(\d+(?:\.\d+)?)\s*GB\s*(?:Bandwidth|Transfer|Traffic)/i,
      );
      const bandwidthTb =
        bwTbDirect > 0 ? bwTbDirect : bwGb > 0 ? Number((bwGb / 1000).toFixed(2)) : 0;
      const portMatch = description.match(/(\d+(?:\.\d+)?\s*(?:Gbps|Mbps))/i);

      results.push({
        provider: this.slug,
        productId: `hostdare-${numericId}`,
        planName,
        location: category.location,
        category: category.category ?? 'vps',
        cpu: cores > 0 ? `${cores} vCPU${cores === 1 ? '' : 's'}` : 'Unknown',
        ramMb,
        storageGb,
        storageType: /\bNVMe\b/i.test(description)
          ? 'NVMe'
          : /\bSSD\b/i.test(description)
            ? 'SSD'
            : 'HDD',
        bandwidthTb,
        ...(category.lineType ? { lineType: category.lineType } : {}),
        ipv4: /ipv4/i.test(description) || !/no\s*ipv4|ipv6\s*only/i.test(description),
        ipv6: /ipv6/i.test(description),
        price: Math.round(numberFrom(priceText || pricing, /(\d+(?:\.\d+)?)/) * 100),
        currency: 'USD',
        billingCycle: parseBillingCycle(pricing),
        inStock,
        orderUrl: orderHref ? new URL(orderHref, PORTAL).href : category.url,
        ...(portMatch
          ? {
              displaySpecs: {
                port: portMatch[1]!.replace(/\s+/g, ''),
              },
            }
          : {}),
      });
    });

    return results;
  }
}
