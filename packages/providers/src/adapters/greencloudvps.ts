import * as cheerio from 'cheerio';
import type { BillingCycle, ProductCategory } from '@vpsknow/shared';
import { fetchProviderHtml } from '../http.js';
import type { ProviderAdapter, StockDisplaySpecs, StockResult } from '../types.js';

const CATEGORIES: readonly { slug: string; url: string; category: ProductCategory }[] = [
  { slug: 'budget-kvm-sale', url: 'https://greencloudvps.com/billing/store/budget-kvm-sale', category: 'vps' },
  { slug: 'ssd-kvm-vps', url: 'https://greencloudvps.com/billing/store/ssd-kvm-vps', category: 'vps' },
  { slug: 'storage-kvm-sale', url: 'https://greencloudvps.com/billing/store/storage-kvm-sale', category: 'storage' },
  { slug: 'cn-premium-optimized', url: 'https://greencloudvps.com/billing/store/cn-premium-optimized', category: 'vps' },
];

type FetchHtml = (provider: string, url: string) => Promise<string>;

function parseBillingCycle(text: string): BillingCycle {
  const t = text.toLowerCase();
  if (t.includes('monthly')) return 'monthly';
  if (t.includes('quarterly')) return 'quarterly';
  if (t.includes('semi-annually')) return 'semi-annually';
  if (t.includes('triennially')) return 'triennially';
  if (t.includes('biennially')) return 'biennially';
  return 'annually';
}

function parseMemoryMb(value: string): number {
  const match = value.match(/(\d+(?:\.\d+)?)\s*(GB|MB)/i);
  if (!match) return 0;
  const amount = parseFloat(match[1]!);
  return match[2]!.toLowerCase() === 'gb' ? Math.round(amount * 1024) : Math.round(amount);
}

function parseStorageGb(value: string): number {
  const match = value.match(/(\d+(?:\.\d+)?)\s*(GB|TB)/i);
  if (!match) return 0;
  const amount = parseFloat(match[1]!);
  return match[2]!.toLowerCase() === 'tb' ? Math.round(amount * 1024) : Math.round(amount);
}

function parseBandwidthTb(value: string): number {
  const match = value.match(/(\d+(?:\.\d+)?)\s*(TB|GB)/i);
  if (!match) return 0;
  const amount = parseFloat(match[1]!);
  return match[2]!.toLowerCase() === 'gb' ? Math.round((amount / 1024) * 1000) / 1000 : amount;
}

function parsePriceCents(text: string): number {
  const match = text.replace(/,/g, '').match(/\$([\d]+(?:\.\d{2})?)/);
  return match ? Math.round(parseFloat(match[1]!) * 100) : 0;
}

function storageType(value: string): string {
  if (value.match(/NVMe/i)) return 'NVMe';
  if (value.match(/SSD/i)) return 'SSD';
  if (value.match(/HDD|SATA/i)) return 'HDD';
  return 'Unknown';
}

function displaySpecs(features: Record<string, string>): StockDisplaySpecs | undefined {
  const remark = [
    ['OS', features['os']],
    ['Control Panel', features['control panel']],
    ['Backup/Snapshot', features['backup/snapshot']],
    ['Note', features['note']],
  ]
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([label, value]) => `${label}: ${value}`)
    .join('; ');

  const specs: StockDisplaySpecs = {
    storage: features['hard drive'] || features['storage'],
    bandwidth: features['bandwidth'],
    port: features['port'],
    remark: remark || undefined,
  };

  return Object.values(specs).some(Boolean) ? specs : undefined;
}

export class GreenCloudVPSAdapter implements ProviderAdapter {
  readonly slug = 'greencloudvps';
  readonly name = 'GreenCloudVPS';
  warnings: readonly string[] = [];

  constructor(private readonly fetchHtml: FetchHtml = fetchProviderHtml) {}

  async check(): Promise<StockResult[]> {
    const results: StockResult[] = [];
    const seen = new Set<string>();
    const failures: string[] = [];
    let successfulCategories = 0;
    this.warnings = [];

    for (const cat of CATEGORIES) {
      try {
        const html = await this.fetchHtml(this.name, cat.url);
        const parsed = this.parse(html, cat.category);
        if (parsed.length === 0) throw new Error('no parseable products');
        successfulCategories++;
        for (const p of parsed) {
          if (!seen.has(p.productId)) {
            seen.add(p.productId);
            results.push(p);
          }
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failures.push(`${cat.slug}: ${message}`);
      }
    }

    if (successfulCategories === 0 || results.length === 0) {
      throw new Error(
        `GreenCloudVPS returned no parseable products; ${failures.length}/${CATEGORIES.length} categories failed. ` +
          failures.slice(0, 3).join('; '),
      );
    }

    this.warnings = failures;
    return results;
  }

  parse(html: string, category: ProductCategory): StockResult[] {
    const $ = cheerio.load(html);
    const results: StockResult[] = [];

    $('.product').each((_, el) => {
      const card = $(el);
      const idAttr = card.attr('id') || '';
      const productIdMatch = idAttr.match(/product(\d+)/);
      const productId = productIdMatch ? productIdMatch[1] : idAttr;
      if (!productId) return;

      const name = card
        .find('span')
        .filter((_, e) => $(e).attr('id')?.endsWith('-name') ?? false)
        .first()
        .text()
        .trim();
      if (!name) return;

      const qtyText = card.find('.qty').text().trim();
      const orderBtn = card.find('.btn-order-now').first();
      const orderHref = orderBtn.attr('href');

      const qtyMatch = qtyText.match(/(\d+)\s+Available/i);
      const outOfStock =
        /out\s*of\s*stock|sold\s*out/i.test(qtyText) ||
        (qtyMatch !== null && parseInt(qtyMatch[1]!, 10) === 0);

      const inStock = !outOfStock && (orderBtn.length > 0 || orderHref !== undefined);

      const features: Record<string, string> = {};
      card.find('.product-desc li').each((_, li) => {
        const value = $(li).find('.feature-value').text().trim();
        const label = $(li).text().replace(value, '').trim().toLowerCase();
        if (label && value) features[label] = value;
      });

      const cpu = features['cpu'] || 'Unknown';
      const ramMb = parseMemoryMb(features['ram'] || '');
      const storageGb = parseStorageGb(features['hard drive'] || features['storage'] || '');
      const bandwidthTb = parseBandwidthTb(features['bandwidth'] || '');
      const location = features['location'] || 'Unknown';
      const ipv4 = parseInt((features['ipv4'] || '0').match(/\d+/)?.[0] || '0', 10) > 0;
      const ipv6 = features['ipv6']
        ? features['ipv6'].toLowerCase() !== 'n/a' && features['ipv6'].toLowerCase() !== 'no'
        : false;

      const priceText = card.find('.product-pricing').text();
      const price = parsePriceCents(priceText);
      const billingCycle = parseBillingCycle(priceText);

      results.push({
        provider: this.slug,
        productId: 'gc-' + productId,
        planName: name,
        location,
        category,
        cpu,
        ramMb,
        storageGb,
        storageType: storageType(features['hard drive'] || features['storage'] || ''),
        bandwidthTb,
        ipv4,
        ipv6,
        price,
        currency: 'USD',
        billingCycle,
        inStock,
        orderUrl: orderHref
          ? new URL(orderHref, 'https://greencloudvps.com').href
          : 'https://greencloudvps.com/billing/store/',
        displaySpecs: displaySpecs(features),
      });
    });

    return results;
  }
}
