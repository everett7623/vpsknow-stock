import * as cheerio from 'cheerio';
import type { BillingCycle } from '@vpsknow/shared';
import { fetchProviderHtml } from '../http.js';
import type { ProviderAdapter, StockResult } from '../types.js';

interface Category {
  slug: string;
  location: string;
  lineType: string;
  url: string;
}

const PORTAL = 'https://www.akkocloud.com';
const CATEGORIES: readonly Category[] = [
  {
    slug: 'sanjose-cn2gia',
    location: 'San Jose',
    lineType: 'CN2 GIA',
    url: `${PORTAL}/cart.php?gid=17`,
  },
  {
    slug: 'frankfurt-cn2gia',
    location: 'Frankfurt',
    lineType: 'CN2 GIA',
    url: `${PORTAL}/cart.php?gid=7`,
  },
  {
    slug: 'london-cn2gia',
    location: 'London',
    lineType: 'CN2 GIA',
    url: `${PORTAL}/cart.php?gid=27`,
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
  if (/每季|quarterly/i.test(text)) return 'quarterly';
  if (/半年|semi[- ]?annually/i.test(text)) return 'semi-annually';
  if (/每年|年付|annually|yearly/i.test(text)) return 'annually';
  if (/两年|biennially/i.test(text)) return 'biennially';
  if (/三年|triennially/i.test(text)) return 'triennially';
  return 'monthly';
}

export class AkkoCloudAdapter implements ProviderAdapter {
  readonly slug = 'akkocloud';
  readonly name = 'AkkoCloud';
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
        `AkkoCloud returned no parseable products; ${failures.length}/${CATEGORIES.length} categories failed. ` +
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
      const planName = card
        .find('[id$="-name"], header span, h3, h4')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();
      const orderBtn = card.find('footer a, .btn-order-now, a[href*="pid="]').first();
      const orderHref = orderBtn.attr('href')?.trim() ?? '';
      // AkkoCloud card IDs are positional (product1, product2...); real PID is in orderHref.
      const pid =
        orderHref.match(/[?&]pid=(\d+)/i)?.[1] ??
        card.attr('id')?.match(/product(\d+)/)?.[1];
      if (!pid || !planName) return;

      const description = (card.find('.product-desc').first().text() || card.text())
        .replace(/\s+/g, ' ')
        .trim();
      const qtyText = card.find('.qty').text().trim();
      const qtyMatch = qtyText.match(/(\d+)/);
      const btnText = orderBtn.text().replace(/\s+/g, ' ').trim();
      const outOfStock =
        /out\s*of\s*stock|sold\s*out|缺货|售罄|已售完|暂无库存/i.test(card.text()) ||
        /缺货|售罄|out\s*of\s*stock/i.test(btnText) ||
        orderBtn.hasClass('disabled') ||
        (qtyMatch !== null && Number.parseInt(qtyMatch[1]!, 10) === 0);
      const inStock = !outOfStock && orderHref.length > 0;

      const pricing = card.find('.product-pricing').first().text().replace(/\s+/g, ' ').trim();
      const priceText = card
        .find('.product-pricing .price')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();

      const cores = Math.round(
        numberFrom(description, /vCPU\s*[:：]\s*(\d+)/i) ||
          numberFrom(description, /(\d+)\s*(?:核|vCPU|Cores?)/i),
      );
      const ramMbDirect = numberFrom(description, /内存\s*[:：]\s*(\d+(?:\.\d+)?)\s*MB/i);
      const ramGb = numberFrom(description, /内存\s*[:：]\s*(\d+(?:\.\d+)?)\s*GB/i);
      const ramMb = ramGb > 0 ? Math.round(ramGb * 1024) : Math.round(ramMbDirect);

      const storageMatch = description.match(
        /(?:空间|硬盘|存储)\s*[:：]\s*(\d+(?:\.\d+)?)\s*(GB|TB|G)/i,
      );
      const storageAmount = storageMatch?.[1] ? Number.parseFloat(storageMatch[1]) : 0;
      const storageGb =
        storageMatch?.[2]?.toUpperCase() === 'TB'
          ? Math.round(storageAmount * 1024)
          : Math.round(storageAmount);

      const bwTbDirect = numberFrom(description, /流量\s*[:：][^0-9]*(\d+(?:\.\d+)?)\s*TB/i);
      const bwGb = numberFrom(description, /流量\s*[:：][^0-9]*(\d+(?:\.\d+)?)\s*GB/i);
      const bandwidthTb =
        bwTbDirect > 0 ? bwTbDirect : bwGb > 0 ? Number((bwGb / 1000).toFixed(2)) : 0;
      const portMatch = description.match(/(\d+(?:\.\d+)?\s*(?:Gbps|Mbps))/i);

      results.push({
        provider: this.slug,
        productId: `akkocloud-${pid}`,
        planName,
        location: category.location,
        category: 'vps',
        cpu: cores > 0 ? `${cores} vCPU${cores === 1 ? '' : 's'}` : 'Unknown',
        ramMb,
        storageGb,
        storageType: /\bNVMe\b/i.test(description)
          ? 'NVMe'
          : /\bSSD\b/i.test(description)
            ? 'SSD'
            : 'HDD',
        bandwidthTb,
        lineType: category.lineType,
        ipv4: /ipv4\s*[:：]\s*[1-9]/i.test(description) || !/无\s*ipv4|ipv6\s*only/i.test(description),
        ipv6: /ipv6/i.test(description),
        price: Math.round(numberFrom(priceText || pricing, /(\d+(?:\.\d+)?)/) * 100),
        currency: /USD|\$/i.test(pricing) ? 'USD' : 'CNY',
        billingCycle: parseBillingCycle(pricing),
        inStock,
        orderUrl: orderHref ? new URL(orderHref, `${PORTAL}/`).href : category.url,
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
