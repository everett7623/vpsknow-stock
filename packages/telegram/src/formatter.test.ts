import { describe, expect, it } from 'vitest';
import type { StockResult } from '@vpsknow/providers';
import {
  formatDailyStockDigest,
  formatOfferMessage,
  formatRestockMessage,
  formatSoldOutEditMessage,
} from './formatter.js';

const htmlFooter =
  '🌐 <a href="https://stock.vpsknow.com">补货监控站</a> | 📢 <a href="https://t.me/vpsknow_offers">补货频道</a> | 🤖 <a href="https://t.me/vpsknow_stock_bot">订阅机器人</a>';
const plainFooter = '🌐 stock.vpsknow.com | 📢 @vpsknow_offers\n🤖 订阅机器人：@vpsknow_stock_bot';

const stockResult: StockResult = {
  provider: 'BuyVM',
  productId: 'slice-1024-lv',
  planName: 'Slice 1024',
  location: 'Las Vegas',
  category: 'vps',
  cpu: '1 Core',
  ramMb: 1024,
  storageGb: 20,
  storageType: 'SSD',
  bandwidthTb: 1,
  ipv4: true,
  ipv6: true,
  price: 350,
  currency: 'USD',
  billingCycle: 'monthly',
  inStock: true,
  orderUrl: 'https://buyvm.net/order',
};

describe('Telegram message formatters', () => {
  it('formats Chinese restock messages with Beijing time', () => {
    const message = formatRestockMessage(
      stockResult,
      'https://stock.vpsknow.com/go/buyvm-slice-1024-lv',
      new Date('2026-08-04T05:28:00.000Z'),
    );

    expect(message).toContain('🟢 <b>补货 · BuyVM</b>');
    expect(message).toContain('📦 <b>Slice 1024</b>');
    expect(message).toContain('• 机房：Las Vegas');
    expect(message).toContain('• 配置：1Core / 1GB / 20GB-SSD / 1TB');
    expect(message).toContain('• 价格：<b>月付 $3.50</b>');
    expect(message).toContain('• 状态：有货');
    expect(message).toContain(
      '🔗 <a href="https://stock.vpsknow.com/go/buyvm-slice-1024-lv">立即购买</a>',
    );
    expect(message).toContain('⏱ 北京时间 2026/08/04 13:28:00');
    expect(message).toContain('#补货 #BuyVM #Las_Vegas #vps');
    expect(message.endsWith(htmlFooter)).toBe(true);
  });

  it.each([
    ['USD', '月付 $3.50'],
    ['EUR', '月付 €3.50'],
    ['GBP', '月付 £3.50'],
    ['CAD', '月付 CA$3.50'],
    ['CNY', '月付 CN¥3.50'],
    ['AED', '月付 AED 3.50'],
  ])('formats merchant currency %s without relabeling it as USD', (currency, expected) => {
    const message = formatRestockMessage({ ...stockResult, currency });

    expect(message).toContain(`• 价格：<b>${expected}</b>`);
  });

  it('formats optional VPS specifications with provider source units', () => {
    const message = formatRestockMessage(
      {
        ...stockResult,
        provider: 'greencloudvps',
        productId: 'gc-2305',
        planName: 'CN Premium Optimized Plan Mini (Singapore)',
        location: 'Singapore Premium Line (CN2GIA/CU PREMIUM/CMI)',
        cpu: '1 core @ EPYC Milan',
        ramMb: 2048,
        storageGb: 20,
        storageType: 'NVMe',
        bandwidthTb: 0.488,
        price: 2500,
        displaySpecs: {
          storage: '20GB NVMe RAID-10',
          bandwidth: '500GB',
          port: '500Mbps',
          remark:
            'OS: Linux; Control Panel: Virtfusion; Backup/Snapshot: Daily Backups; Note: No refund/Money back on this plan.',
        },
        lineType: 'CN2 GIA',
      },
      'https://stock.vpsknow.com/go/greencloudvps-gc-2305',
      new Date('2026-08-05T06:51:15.000Z'),
    );

    expect(message).toContain('• 线路：CN2 GIA');
    expect(message).toContain('• 配置：1core@EPYCMilan / 2GB / 20GB NVMe RAID-10 / 500Mbps / 500GB');
    expect(message).toContain('• 价格：<b>月付 $25.00</b>');
    expect(message).not.toContain('0.488 TB');
  });

  it('formats unmetered bandwidth as 无限流量 and omits 0TB when unknown', () => {
    const unmetered = formatRestockMessage({
      ...stockResult,
      bandwidthTb: 0,
      displaySpecs: { bandwidth: 'Unmetered' },
    });
    expect(unmetered).toContain('• 配置：1Core / 1GB / 20GB-SSD / 无限流量');
    expect(unmetered).not.toContain('0TB');

    const unknownBw = formatRestockMessage({
      ...stockResult,
      bandwidthTb: 0,
    });
    expect(unknownBw).toContain('• 配置：1Core / 1GB / 20GB-SSD');
    expect(unknownBw).not.toContain('0TB');
  });

  it('builds an HTML sold-out edit that strikes through the original restock without duplicate header', () => {
    const original = formatRestockMessage(
      stockResult,
      'https://stock.vpsknow.com/go/buyvm-slice-1024-lv',
      new Date('2026-08-04T05:28:00.000Z'),
    );
    const edited = formatSoldOutEditMessage(original);

    expect(edited).not.toContain('原补货通知已划掉');
    expect(edited.startsWith('<s>🔴 已售罄 · BuyVM')).toBe(true);
    expect(edited.endsWith('</s>')).toBe(true);
    expect(edited).toContain('• 状态：已售罄');
    expect(edited).toContain('🌐 补货监控站 | 📢 补货频道 | 🤖 订阅机器人');
  });

  it('escapes HTML when striking through sold-out content', () => {
    const edited = formatSoldOutEditMessage('价格 < $5 & more');
    expect(edited).toContain('价格 &lt; $5 &amp; more');
  });

  it('formats Chinese offers with merchant order and forum source URLs', () => {
    const orderUrl = 'https://example.com/order';
    const originalUrl = 'https://lowendtalk.com/discussion/12345/example-offer';
    const message = formatOfferMessage({
      provider: 'ExampleHost',
      title: 'ExampleHost VPS Flash Sale',
      locations: 'Los Angeles',
      price: '$12.00',
      category: 'VPS',
      billing: 'year',
      postedAt: '2026-08-04',
      couponCode: 'FLASH26',
      originalUrl,
      orderUrl,
    });

    expect(message).toContain('🔥 <b>新优惠 · ExampleHost</b>');
    expect(message).toContain(`<a href="${orderUrl}">立即购买</a>`);
    expect(message).toContain(`<a href="${originalUrl}">查看原帖（LowEndTalk）</a>`);
    expect(message).toContain('• 机房：Los Angeles');
    expect(message).toContain('• 价格：<b>$12.00/年起</b>');
    expect(message).toContain('• 优惠码：<code>FLASH26</code>');
    expect(message).toContain('#优惠 #ExampleHost #VPS #Los_Angeles');
    expect(message).not.toContain('go.uukk.de');
    expect(message.endsWith(htmlFooter)).toBe(true);
  });

  it('extracts fuller VPS specs from offer title and body when available', () => {
    const message = formatOfferMessage({
      provider: 'CubePath',
      title: 'CubePath | NEW Spot VPS – Up to 60% OFF | 2 GB RAM from ~$3.12/mo with IPv4 | US & EU',
      locations: 'US, EU',
      price: '$3.12',
      category: 'VPS',
      billing: 'month',
      postedAt: '2026-12-15',
      couponCode: null,
      originalUrl: 'https://lowendtalk.com/discussion/220001/cubepath',
      body: '2 vCPU, 2 GB RAM, 40 GB NVMe SSD, 1 Gbps Port, 2 TB Bandwidth, 1x IPv4 + /64 IPv6',
    });

    expect(message).toContain('• 机房：US, EU');
    expect(message).toContain('• 配置：2 vCPU / 2GB RAM / 40GB NVMe / 1Gbps / 2TB流量 / IPv4+IPv6');
    expect(message.endsWith(htmlFooter)).toBe(true);
  });

  it('keeps the forum source when no merchant order URL is available', () => {
    const originalUrl = 'https://lowendtalk.com/discussion/12345/example-offer';
    const message = formatOfferMessage({
      provider: 'ExampleHost',
      title: 'ExampleHost VPS Flash Sale',
      locations: 'Los Angeles',
      price: '$12.00',
      category: 'VPS',
      billing: 'year',
      postedAt: '2026-08-04',
      couponCode: null,
      originalUrl,
      orderUrl: null,
    });

    expect(message).not.toContain('立即购买');
    expect(message).toContain(`<a href="${originalUrl}">查看原帖（LowEndTalk）</a>`);
    expect(message.endsWith(htmlFooter)).toBe(true);
  });

  it('omits Source for non-approved forum hosts', () => {
    const message = formatOfferMessage({
      provider: 'ExampleHost',
      title: 'ExampleHost VPS Flash Sale',
      locations: 'Los Angeles',
      price: '$12.00',
      category: 'VPS',
      billing: 'year',
      postedAt: '2026-08-04',
      couponCode: null,
      originalUrl: 'https://poorvps.com/deal/123',
      orderUrl: 'https://example.com/order',
    });

    expect(message).toContain('<a href="https://example.com/order">立即购买</a>');
    expect(message).not.toContain('查看原帖');
    expect(message).not.toContain('poorvps');
  });

  it('limits multi-location offers to event, provider, and category tags', () => {
    const message = formatOfferMessage({
      provider: 'JUST.HOSTING',
      title: 'HOT Summer Sale',
      locations: 'Los Angeles, New York, Tokyo, Singapore',
      price: '$8.00',
      category: 'VPS',
      billing: 'month',
      postedAt: '2026-08-03',
      couponCode: 'HOTSS50',
      originalUrl: 'https://lowendtalk.com/discussion/219764/example',
      orderUrl: 'https://just.hosting/order',
    });

    expect(message).toContain('#优惠 #JUST_HOSTING #VPS');
    expect(message).not.toContain('#Los_Angeles');
  });

  it('rejects an invalid restock detection date', () => {
    expect(() => formatRestockMessage(stockResult, undefined, new Date('invalid'))).toThrow(
      'detectedAt must be a valid date',
    );
  });

  it('formats a daily in-stock digest grouped by provider', () => {
    const message = formatDailyStockDigest(
      [
        {
          provider: 'BuyVM',
          planName: 'Slice 1024',
          location: 'Las Vegas',
          specs: '1C / 1GB / 20GB',
          price: '月付 $3.50',
          orderUrl: 'https://stock.vpsknow.com/go/buyvm',
        },
        {
          provider: 'BandwagonHost',
          planName: 'THE PLAN',
          location: 'DC6',
          lineType: 'CN2 GIA-E',
          specs: '2C / 2GB / 40GB',
          price: '年付 $49.99',
          orderUrl: 'https://stock.vpsknow.com/go/bwg',
        },
      ],
      new Date('2026-11-25T03:00:00.000Z'),
    );

    expect(message).toContain('💻 每日有货汇总');
    expect(message).toContain('有货：2');
    expect(message).toContain('—— BandwagonHost（1）——');
    expect(message).toContain('• 线路：CN2 GIA-E');
    expect(message).toContain('—— BuyVM（1）——');
    expect(message.endsWith(plainFooter)).toBe(true);
  });
});
