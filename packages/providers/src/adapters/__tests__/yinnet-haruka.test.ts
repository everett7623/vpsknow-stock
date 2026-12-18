import { describe, expect, it, vi } from 'vitest';
import { YinnetAdapter } from '../yinnet.js';
import { HarukaAdapter } from '../haruka.js';

const YINNET_SG_HTML = `
<div class="products">
  <div class="product yn-product-card" id="product113">
    <header class="yn-product-header">
      <h2 id="product113-name">新加坡| VPS ②</h2>
      <span class="qty">9 可用</span>
    </header>
    <div class="product-pricing yn-product-price" id="product113-price">
      <span class="yn-price-caption">起</span>
      <span class="price">$16.00 USD</span>
      <span class="yn-price-cycle"> 月繳 </span>
    </div>
    <div class="product-desc yn-product-specifications">
      <div id="product113-description" class="yn-product-description">
        CPU：2核<br>
        內存：2GB<br>
        硬盤：20GB<br>
        帶寬：1000Mbps<br>
        流量：4000GB<br>
        IP：1 IPv4 + IPv6（雙原生）<br>
        線路：國際綫路
      </div>
    </div>
    <footer class="yn-product-footer">
      <a href="/index.php?rp=/store/sgvps/sgvps2" class="btn btn-success btn-order-now yn-product-buy">選擇方案</a>
    </footer>
  </div>
  <div class="product yn-product-card" id="product114">
    <header class="yn-product-header">
      <h2 id="product114-name">美國雙ISP|多IP型 VPS ①</h2>
      <span class="qty">0 可用</span>
    </header>
    <div class="product-pricing yn-product-price">
      <span class="price">$60.00 USD</span>
      <span class="yn-price-cycle"> 月繳 </span>
    </div>
    <div class="product-desc yn-product-specifications">
      <div class="yn-product-description">
        CPU：2核<br>
        內存：2GB<br>
        硬盤：20GB NVMe<br>
        帶寬：200Mbps<br>
        流量：2TB<br>
        IP：10 IPv4（雙ISP）
      </div>
    </div>
    <footer class="yn-product-footer">
      <a href="/index.php?rp=/store/vps/us-multi" class="btn btn-default btn-order-now disabled">缺貨</a>
    </footer>
  </div>
</div>
`;

const HARUKA_UK_HTML = `
<div class="products">
  <div class="product clearfix" id="product75">
    <header>
      <span id="product75-name">CVT-Standard-1G</span>
      <span class="qty">12 Available</span>
    </header>
    <div class="product-desc">
      <p>1 vCPU Core<br>1 GB RAM<br>20 GB NVMe SSD<br>1000 GB Bandwidth<br>10 Gbps Port<br>1 IPv4 + /64 IPv6<br>Coventry, UK</p>
    </div>
    <footer>
      <div class="product-pricing"><span class="price">$14.99 USD</span> Annually</div>
      <a href="/cart.php?a=add&pid=75" class="btn btn-success btn-order-now">Order Now</a>
    </footer>
  </div>
  <div class="product clearfix" id="product76">
    <header>
      <span id="product76-name">HKG-Lite-1G</span>
      <span class="qty">0 Available</span>
    </header>
    <div class="product-desc">
      <p>1 vCPU Core<br>1 GB RAM<br>15 GB SSD<br>1 TB Transfer<br>10 Gbps Port<br>1 IPv4</p>
    </div>
    <footer>
      <div class="product-pricing"><span class="price">$2.99 USD</span> Monthly</div>
      <a href="/cart.php?a=add&pid=47" class="btn btn-default btn-order-now disabled">Out of Stock</a>
    </footer>
  </div>
</div>
`;

describe('Reviewed WHMCS Provider Adapters (Yinnet & Haruka)', () => {
  it('parses Yinnet Traditional Chinese WHMCS cards with stock status and multi-region inference', async () => {
    const fetchHtml = vi.fn(async () => YINNET_SG_HTML);
    const adapter = new YinnetAdapter(fetchHtml);
    const results = await adapter.check();

    expect(fetchHtml).toHaveBeenCalledTimes(15);
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      provider: 'yinnet',
      productId: 'yinnet-113',
      planName: '新加坡| VPS ②',
      location: 'Seoul',
      category: 'vps',
      cpu: '2 vCPUs',
      ramMb: 2048,
      storageGb: 20,
      storageType: 'SSD',
      bandwidthTb: 4,
      ipv4: true,
      ipv6: true,
      price: 1600,
      currency: 'USD',
      billingCycle: 'monthly',
      inStock: true,
      orderUrl: 'https://www.yin-net.com/index.php?rp=/store/sgvps/sgvps2',
      displaySpecs: { port: '1000Mbps' },
    });
    expect(results[1]).toMatchObject({
      productId: 'yinnet-114',
      storageType: 'NVMe',
      bandwidthTb: 2,
      price: 6000,
      inStock: false,
    });
  });

  it('infers Yinnet multi-IP category locations from Chinese plan names', () => {
    const adapter = new YinnetAdapter();
    const parsed = adapter.parse(YINNET_SG_HTML, {
      slug: 'vps',
      location: 'Multi-Region',
      category: 'vps',
      url: 'https://www.yin-net.com/index.php?rp=/store/vps',
    });

    expect(parsed[0]?.location).toBe('Singapore');
    expect(parsed[1]?.location).toBe('Los Angeles');
  });

  it('parses Haruka Network WHMCS cards using real cart PID and location inference', async () => {
    const fetchHtml = vi.fn(async () => HARUKA_UK_HTML);
    const adapter = new HarukaAdapter(fetchHtml);
    const results = await adapter.check();

    expect(fetchHtml).toHaveBeenCalledTimes(4);
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      provider: 'haruka',
      productId: 'haruka-75',
      planName: 'CVT-Standard-1G',
      location: 'Coventry',
      cpu: '1 vCPU',
      ramMb: 1024,
      storageGb: 20,
      storageType: 'NVMe',
      bandwidthTb: 1,
      ipv4: true,
      ipv6: true,
      price: 1499,
      currency: 'USD',
      billingCycle: 'annually',
      inStock: true,
      orderUrl: 'https://billing.haruka.cloud/cart.php?a=add&pid=75',
      displaySpecs: { port: '10Gbps' },
    });
    expect(results[1]).toMatchObject({
      productId: 'haruka-47',
      location: 'Hong Kong',
      inStock: false,
    });
  });

  it('fails closed when all categories return empty HTML', async () => {
    const emptyFetch = vi.fn(async () => '<html><body>Empty</body></html>');
    await expect(new YinnetAdapter(emptyFetch).check()).rejects.toThrow(/no parseable products/i);
    await expect(new HarukaAdapter(emptyFetch).check()).rejects.toThrow(/no parseable products/i);
  });
});
