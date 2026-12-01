import * as cheerio from 'cheerio';
import type { BillingCycle } from '@vpsknow/shared';
import { fetchProviderHtml } from '../http.js';
import type { ProviderAdapter, StockResult } from '../types.js';

interface Category {
  slug: string;
  label: string;
  location: string;
  lineType?: string;
  url: string;
}

const PORTAL = 'https://digitalvirt.com';
const CATEGORIES: readonly Category[] = [
  { slug: 'la-vps', label: 'LA 9929', location: 'Los Angeles', lineType: 'AS9929', url: `${PORTAL}/store/la-vps` },
  { slug: 'la-vps-cn2gia', label: 'LA CN2 GIA', location: 'Los Angeles', lineType: 'CN2 GIA', url: `${PORTAL}/store/la-vps-cn2gia` },
  { slug: 'la-vps-cmin2', label: 'LA CMIN2', location: 'Los Angeles', lineType: 'CMIN2', url: `${PORTAL}/store/la-vps-cmin2` },
  { slug: 'la-vps-4837', label: 'LA 4837', location: 'Los Angeles', lineType: 'AS4837', url: `${PORTAL}/store/la-vps-4837` },
  { slug: 'la-vps-pro', label: 'LA Pro', location: 'Los Angeles', lineType: 'CN2 GIA', url: `${PORTAL}/store/la-vps-pro` },
  { slug: 'la-vps-lite', label: 'LA Lite', location: 'Los Angeles', url: `${PORTAL}/store/la-vps-lite` },
  { slug: 'lightvm-9929', label: 'LA LightVM 9929', location: 'Los Angeles', lineType: 'AS9929', url: `${PORTAL}/store/lightvm-9929` },
  { slug: 'germany-vps', label: 'DE 9929', location: 'Frankfurt', lineType: 'AS9929', url: `${PORTAL}/store/germany-vps` },
  { slug: 'uk-9929', label: 'UK 9929', location: 'London', lineType: 'AS9929', url: `${PORTAL}/store/uk-9929` },
  { slug: 'hk-vps-premium', label: 'HK Pro', location: 'Hong Kong', lineType: 'CN2 GIA', url: `${PORTAL}/store/hk-vps-premium` },
  { slug: 'hk-plus-vps', label: 'HK Plus', location: 'Hong Kong', lineType: 'Direct', url: `${PORTAL}/store/hk-plus-vps` },
  { slug: 'hk-mg-vps', label: 'HK Lite', location: 'Hong Kong', url: `${PORTAL}/store/hk-mg-vps` },
  { slug: 'jp-vps-lite', label: 'JP Tokyo', location: 'Tokyo', url: `${PORTAL}/store/jp-vps-lite` },
  { slug: 'tiktok', label: 'TikTok', location: 'Los Angeles', lineType: 'ISP', url: `${PORTAL}/store/tiktok` },
] as const;

type FetchHtml = (provider: string, url: string) => Promise<string>;

function numberFrom(text: string, pattern: RegExp): number {
  const match = text.match(pattern);
  if (!match?.[1]) return 0;
  const parsed = Number.parseFloat(match[1].replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseBillingCycle(text: string): BillingCycle {
  if (/季付|quarterly/i.test(text)) return 'quarterly';
  if (/半年|semi[- ]?annually/i.test(text)) return 'semi-annually';
  if (/年付|annually|yearly/i.test(text)) return 'annually';
  if (/两年|biennially/i.test(text)) return 'biennially';
  if (/三年|triennially/i.test(text)) return 'triennially';
  return 'monthly';
}

export class DigitalVirtAdapter implements ProviderAdapter {
  readonly slug = 'digitalvirt';
  readonly name = 'DigitalVirt';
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
        `DigitalVirt returned no parseable products; ${failures.length}/${CATEGORIES.length} categories failed. ` +
          failures.slice(0, 3).join('; '),
      );
    }

    this.warnings = failures;
    return results;
  }

  parse(html: string, category: Category): StockResult[] {
    const $ = cheerio.load(html);
    const results: StockResult[] = [];
    const seenPids = new Set<string>();

    $('a[href*="cart.php?a=add&pid="]').each((_, anchorEl) => {
      const anchor = $(anchorEl);
      const orderHref = anchor.attr('href')?.trim() ?? '';
      const pid = orderHref.match(/[?&]pid=(\d+)/i)?.[1];
      if (!pid || seenPids.has(pid)) return;

      const card = anchor.closest('div.bg-white, .product');
      if (card.length === 0) return;

      const rawName = card
        .find('.text-3xl.font-medium, [id$="-name"], h3, h4')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();
      if (!rawName) return;
      seenPids.add(pid);

      const planName = `${category.label} ${rawName}`;
      const cardText = card.text().replace(/\s+/g, ' ').trim();
      const btnText = anchor.text().replace(/\s+/g, ' ').trim();
      const availMatch = btnText.match(/(\d+)\s*(?:可用|Available)/i);
      const outOfStock =
        /售罄|缺货|已售完|out\s*of\s*stock|sold\s*out/i.test(btnText) ||
        anchor.hasClass('disabled') ||
        (availMatch !== null && Number.parseInt(availMatch[1]!, 10) === 0);
      const inStock = !outOfStock;

      const priceBlock = card
        .find('div.flex.items-end, .product-pricing')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();
      const priceText = card
        .find('div.flex.items-end span.font-medium, .product-pricing .price')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();

      const cores = Math.round(
        numberFrom(cardText, /核心\s*(\d+)\s*核?/i) ||
          numberFrom(cardText, /(\d+)\s*(?:核|vCPU|Cores?)/i),
      );
      const ramGb = numberFrom(cardText, /内存\s*(\d+(?:\.\d+)?)\s*GB?/i);
      const ramMbDirect = numberFrom(cardText, /内存\s*(\d+(?:\.\d+)?)\s*MB/i);
      const ramMb = ramGb > 0 ? Math.round(ramGb * 1024) : Math.round(ramMbDirect);

      const storageMatch = cardText.match(/(?:存储|系统盘|硬盘)\s*(\d+(?:\.\d+)?)\s*(TB|GB|G)/i);
      const storageAmount = storageMatch?.[1] ? Number.parseFloat(storageMatch[1]) : 0;
      const storageGb =
        storageMatch?.[2]?.toUpperCase() === 'TB'
          ? Math.round(storageAmount * 1024)
          : Math.round(storageAmount);

      const unmetered = /(?:流量包|流量)\s*(?:不限|无限|unlimited|unmetered)/i.test(cardText);
      const bwTbDirect = unmetered
        ? 0
        : numberFrom(cardText, /(?:流量包|流量)\s*(\d+(?:\.\d+)?)\s*(?:TB|TiB|T)\b/i);
      const bwGb = unmetered
        ? 0
        : numberFrom(cardText, /(?:流量包|流量)\s*(\d+(?:\.\d+)?)\s*(?:GB|GiB|G)/i);
      const bandwidthTb =
        bwTbDirect > 0 ? bwTbDirect : bwGb > 0 ? Number((bwGb / 1000).toFixed(2)) : 0;
      const portMatch = cardText.match(/(?:带宽|峰值)\s*(\d+(?:\.\d+)?\s*(?:Gbps|Mbps))/i);

      results.push({
        provider: this.slug,
        productId: `digitalvirt-${pid}`,
        planName,
        location: category.location,
        category: 'vps',
        cpu: cores > 0 ? `${cores} vCPU${cores === 1 ? '' : 's'}` : 'Unknown',
        ramMb,
        storageGb,
        storageType: /\bNVMe\b/i.test(cardText)
          ? 'NVMe'
          : /\bHDD\b/i.test(cardText)
            ? 'HDD'
            : 'SSD',
        bandwidthTb,
        ...(category.lineType ? { lineType: category.lineType } : {}),
        ipv4: !/无\s*ipv4|ipv6\s*only/i.test(cardText),
        ipv6: /ipv6/i.test(cardText),
        price: Math.round(numberFrom(priceText || priceBlock, /(\d+(?:\.\d+)?)/) * 100),
        currency: /USD|\$/i.test(priceBlock) ? 'USD' : 'CNY',
        billingCycle: parseBillingCycle(priceBlock),
        inStock,
        orderUrl: new URL(orderHref, PORTAL).href,
        ...(portMatch || unmetered
          ? {
              displaySpecs: {
                ...(portMatch ? { port: portMatch[1]!.replace(/\s+/g, '') } : {}),
                ...(unmetered ? { bandwidth: 'Unmetered' } : {}),
              },
            }
          : {}),
      });
    });

    return results;
  }
}
