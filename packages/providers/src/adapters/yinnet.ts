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

const PORTAL = 'https://www.yin-net.com';
const CATEGORIES: readonly Category[] = [
  { slug: 'krisp', location: 'Seoul', category: 'vps', url: `${PORTAL}/index.php?rp=/store/krisp` },
  { slug: 'sgvps', location: 'Singapore', category: 'vps', url: `${PORTAL}/index.php?rp=/store/sgvps` },
  { slug: 'isp-vps', location: 'Los Angeles', category: 'vps', url: `${PORTAL}/index.php?rp=/store/isp-vps` },
  { slug: 'twvps', location: 'Taipei', category: 'vps', url: `${PORTAL}/index.php?rp=/store/twvps` },
  { slug: 'vnvps', location: 'Vietnam', category: 'vps', url: `${PORTAL}/index.php?rp=/store/vnvps` },
  { slug: 'jpvsp-vps', location: 'Tokyo', category: 'vps', url: `${PORTAL}/index.php?rp=/store/jpvsp-vps` },
  { slug: 'ukisp', location: 'London', category: 'vps', url: `${PORTAL}/index.php?rp=/store/ukisp` },
  { slug: 'hkisp', location: 'Hong Kong', category: 'vps', url: `${PORTAL}/index.php?rp=/store/hkisp` },
  { slug: 'myisp-vps', location: 'Malaysia', category: 'vps', url: `${PORTAL}/index.php?rp=/store/myisp-vps` },
  { slug: 'frisp', location: 'Paris', category: 'vps', url: `${PORTAL}/index.php?rp=/store/frisp` },
  { slug: 'deisp', location: 'Frankfurt', category: 'vps', url: `${PORTAL}/index.php?rp=/store/deisp` },
  { slug: 'esispe', location: 'Spain', category: 'vps', url: `${PORTAL}/index.php?rp=/store/esispe` },
  { slug: 'vps', location: 'Multi-Region', category: 'vps', url: `${PORTAL}/index.php?rp=/store/vps` },
  { slug: 'isp', location: 'Seoul', category: 'dedicated', url: `${PORTAL}/index.php?rp=/store/isp` },
  { slug: 'sgwlj', location: 'Singapore', category: 'dedicated', url: `${PORTAL}/index.php?rp=/store/sgwlj` },
] as const;

type FetchHtml = (provider: string, url: string) => Promise<string>;

function numberFrom(text: string, pattern: RegExp): number {
  const match = text.match(pattern);
  if (!match?.[1]) return 0;
  const parsed = Number.parseFloat(match[1].replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseBillingCycle(text: string): BillingCycle {
  if (/quarterly|季繳|季缴|季付/i.test(text)) return 'quarterly';
  if (/semi[- ]?annually|半年/i.test(text)) return 'semi-annually';
  if (/annually|yearly|年繳|年缴|年付/i.test(text)) return 'annually';
  if (/biennially|兩年|两年/i.test(text)) return 'biennially';
  if (/triennially|三年/i.test(text)) return 'triennially';
  return 'monthly';
}

function inferLocation(planName: string, fallback: string): string {
  if (fallback !== 'Multi-Region') return fallback;
  if (/韓國|韩国|Korea|Seoul/i.test(planName)) return 'Seoul';
  if (/新加坡|Singapore/i.test(planName)) return 'Singapore';
  if (/日本|Tokyo|Japan/i.test(planName)) return 'Tokyo';
  if (/台灣|台湾|Taiwan|Taipei/i.test(planName)) return 'Taipei';
  if (/美國|美国|US|Los Angeles/i.test(planName)) return 'Los Angeles';
  if (/英國|英国|UK|London/i.test(planName)) return 'London';
  if (/香港|Hong Kong/i.test(planName)) return 'Hong Kong';
  if (/越南|Vietnam/i.test(planName)) return 'Vietnam';
  if (/馬來西亞|马来西亚|Malaysia/i.test(planName)) return 'Malaysia';
  if (/法國|法国|France|Paris/i.test(planName)) return 'Paris';
  if (/德國|德国|Germany|Frankfurt/i.test(planName)) return 'Frankfurt';
  if (/西班牙|Spain/i.test(planName)) return 'Spain';
  return 'Multi-Region';
}

export class YinnetAdapter implements ProviderAdapter {
  readonly slug = 'yinnet';
  readonly name = 'Yinnet';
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
        `Yinnet returned no parseable products; ${failures.length}/${CATEGORIES.length} categories failed. ` +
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
      const orderBtn = card
        .find('.btn-order-now, footer a[href*="/store/"], footer a[href*="cart.php"]')
        .first();
      const orderHref = orderBtn.attr('href')?.trim() ?? '';
      const pidFromHref = orderHref.match(/[?&]pid=(\d+)/i)?.[1];
      const numericId = pidFromHref ?? card.attr('id')?.match(/product(\d+)/)?.[1];

      const planName = card
        .find('[id$="-name"], header h2, header span, h3, h4')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();
      if (!numericId || !planName) return;

      const description = (card.find('.product-desc').first().text() || card.text())
        .replace(/\s+/g, ' ')
        .trim();
      const quantityText = card.find('.qty').text().trim();
      const quantity = quantityText.match(/(\d+)\s*(?:Available|可用|件|台)/i);
      const outOfStock =
        /out\s*of\s*stock|sold\s*out|缺貨|缺货|售罄|已售罄|暫無庫存|暂无库存/i.test(card.text()) ||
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
        numberFrom(description, /CPU[：:]\s*(\d+)\s*(?:核|Cores?|vCPU)/i) ||
          numberFrom(description, /(\d+)\s*(?:核|vCPU|vCores?|Cores?)/i),
      );
      const ramGb =
        numberFrom(description, /(?:內存|内存|RAM)[：:]\s*(\d+(?:\.\d+)?)\s*GB/i) ||
        numberFrom(description, /(\d+(?:\.\d+)?)\s*GB\s*(?:ECC\s*)?RAM/i);
      const ramMb =
        ramGb > 0
          ? Math.round(ramGb * 1024)
          : Math.round(
              numberFrom(description, /(?:內存|内存|RAM)[：:]\s*(\d+)\s*MB/i) ||
                numberFrom(description, /(\d+)\s*MB\s*RAM/i),
            );

      const storageMatch =
        description.match(/(?:硬盤|硬盘|磁盤|磁盘|Disk|Storage)[：:]\s*(\d+(?:\.\d+)?)\s*(GB|TB)/i) ||
        description.match(/(\d+(?:\.\d+)?)\s*(GB|TB)\s*(?:NVMe|SSD|HDD|Disk|Storage)/i);
      const storageAmount = storageMatch?.[1] ? Number.parseFloat(storageMatch[1]) : 0;
      const storageGb =
        storageMatch?.[2]?.toUpperCase() === 'TB'
          ? Math.round(storageAmount * 1024)
          : Math.round(storageAmount);

      const unmetered = /unlimited|unmetered|無限|无限|不限流量/i.test(`${planName} ${description}`);
      const bwTbDirect = unmetered
        ? 0
        : numberFrom(description, /(?:流量|Bandwidth|Transfer)[：:]\s*(\d+(?:\.\d+)?)\s*TB/i) ||
          numberFrom(description, /(\d+(?:\.\d+)?)\s*TB\s*(?:流量|Bandwidth|\/Month)/i);
      const bwGb = unmetered
        ? 0
        : numberFrom(description, /(?:流量|Bandwidth|Transfer)[：:]\s*(\d+(?:\.\d+)?)\s*GB/i) ||
          numberFrom(description, /(\d+(?:\.\d+)?)\s*GB\s*(?:流量|Bandwidth|\/Month)/i);
      const bandwidthTb =
        bwTbDirect > 0 ? bwTbDirect : bwGb > 0 ? Number((bwGb / 1000).toFixed(2)) : 0;

      const portMatch =
        description.match(/(?:帶寬|带宽|Port|Bandwidth)[：:]\s*(\d+(?:\.\d+)?\s*(?:Gbps|Mbps))/i) ||
        description.match(/(\d+(?:\.\d+)?\s*(?:Gbps|Mbps))/i);

      const lineType = detectOptimizedLine(`${planName} ${description}`);
      const currency = /CNY|RMB|￥|¥/i.test(priceText || pricing)
        ? 'CNY'
        : /EUR|€/i.test(priceText || pricing)
          ? 'EUR'
          : 'USD';

      results.push({
        provider: this.slug,
        productId: `yinnet-${numericId}`,
        planName,
        location: inferLocation(planName, category.location),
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
        ipv4: /ipv4/i.test(description) || !/no\s*ipv4|ipv6\s*only|純\s*ipv6|纯\s*ipv6/i.test(description),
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
