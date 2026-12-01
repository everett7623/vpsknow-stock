import { describe, expect, it, vi } from 'vitest';
import { HostDareAdapter } from '../hostdare.js';
import { AkkoCloudAdapter } from '../akkocloud.js';
import { JuhostAdapter } from '../juhost.js';
import { DigitalVirtAdapter } from '../digitalvirt.js';
import { TudcloudAdapter } from '../tudcloud.js';
import { OrangeVPSAdapter } from '../orangevps.js';

const HOSTDARE_HTML = `
<div class="products">
  <div class="product clearfix" id="product106">
    <header>
      <span id="product106-name">CSSD1</span>
      <span class="qty">24 Available</span>
    </header>
    <div class="product-desc">
      <p>1 vCPU Core<br>25 GB NVMe SSD<br>1 GB RAM<br>500 GB Bandwidth/month<br>50 Mbps CN2 GIA<br>1 dedicated IPv4<br>/64 of IPv6</p>
    </div>
    <footer>
      <div class="product-pricing"><span class="price">$60.99 USD</span> Annually</div>
      <a href="/store/premium-china-optimized-nvme-kvm/cssd1" class="btn btn-success btn-sm btn-order-now">Order Now</a>
    </footer>
  </div>
  <div class="product clearfix" id="product107">
    <header>
      <span id="product107-name">CSSD2</span>
      <span class="qty">0 Available</span>
    </header>
    <div class="product-desc">
      <p>2 vCPU Cores<br>50 GB NVMe SSD<br>2 GB RAM<br>1 TB Bandwidth/month<br>1 dedicated IPv4</p>
    </div>
    <footer>
      <div class="product-pricing"><span class="price">$115.99 USD</span> Annually</div>
      <a href="/store/premium-china-optimized-nvme-kvm/cssd2" class="btn btn-success btn-sm btn-order-now disabled">Out of Stock</a>
    </footer>
  </div>
</div>
`;

const AKKOCLOUD_HTML = `
<div class="products">
  <div class="product clearfix" id="product1">
    <header><span id="product1-name">美国圣何塞KVM-CN2-A2 mini年付特惠套餐</span></header>
    <div class="product-desc">
      <p>vCPU：1<br>内存：1024 MB<br>空间：15 GB SSD<br>流量：双向800 GB / 月（1000Mbps带宽）<br>IPv4：1</p>
    </div>
    <footer>
      <div class="product-pricing"><span class="price">￥499.00CNY</span> 每年</div>
      <a href="cart.php?a=add&pid=175" class="btn btn-success btn-sm">立即订购</a>
    </footer>
  </div>
  <div class="product clearfix" id="product2">
    <header><span id="product2-name">美国圣何塞KVM-CN2-B1</span><span class="qty">0</span></header>
    <div class="product-desc">
      <p>vCPU：2<br>内存：2 GB<br>空间：20 GB NVMe<br>流量：双向1.5 TB / 月（500Mbps带宽）<br>IPv4：1</p>
    </div>
    <footer>
      <div class="product-pricing"><span class="price">￥149.99CNY</span> 每月</div>
      <a href="cart.php?a=add&pid=178" class="btn btn-default btn-sm disabled">缺货</a>
    </footer>
  </div>
</div>
`;

const JUHOST_HTML = `
<div class="products">
  <div class="product clearfix" id="product22">
    <header><span id="product22-name">HK Global BGP Experience</span></header>
    <div class="product-desc">
      <p>1Core CPU<br>1GB RAM<br>20GB DISK<br>500GB/Month BW<br>100Mbps PORT<br>1 IPv4<br>1 IPv6</p>
    </div>
    <footer>
      <div class="product-pricing">Starting from <span class="price">$3.90 USD</span> Monthly</div>
      <a href="/store/hkntvm/hk-global-bgp-experience" class="btn btn-success btn-sm btn-order-now">Order Now</a>
    </footer>
  </div>
  <div class="product clearfix" id="product48">
    <header><span id="product48-name">HK China Optimized Experience</span><span class="qty">0 Available</span></header>
    <div class="product-desc">
      <p>1Core CPU<br>1GB RAM<br>20GB DISK<br>100GB/Month BW<br>50Mbps PORT<br>1 IPv4</p>
    </div>
    <footer>
      <div class="product-pricing">Starting from <span class="price">$14.90 USD</span> Monthly</div>
      <a href="/store/hkntvm/hk-china-optimized-experience" class="btn btn-success btn-sm btn-order-now">Order Now</a>
    </footer>
  </div>
</div>
`;

const DIGITALVIRT_HTML = `
<div class="grid gap-6">
  <div class="bg-white rounded-xl p-10">
    <div class="flex"><div class="text-3xl font-medium">L1-1C1G</div></div>
    <ul>
      <li><span>核心</span><strong>1核</strong></li>
      <li><span>内存</span><strong>1GB</strong></li>
      <li><span>存储</span><strong>20G NVMe</strong></li>
      <li><span>带宽</span><strong>100Mbps</strong></li>
      <li><span>流量</span><strong>1000G/月</strong></li>
    </ul>
    <div class="flex items-end gap-2">
      <span class="font-medium text-3xl">￥39.00</span>
      <span>月付</span>
    </div>
    <a href="/cart.php?a=add&pid=9" class="block">售罄</a>
  </div>
  <div class="bg-white rounded-xl p-10">
    <div class="flex"><div class="text-3xl font-medium">L2-2C2G</div></div>
    <ul>
      <li><span>核心</span><strong>2核</strong></li>
      <li><span>内存</span><strong>2GB</strong></li>
      <li><span>存储</span><strong>40G NVMe</strong></li>
      <li><span>带宽</span><strong>300Mbps</strong></li>
      <li><span>流量</span><strong>2TB/月</strong></li>
    </ul>
    <div class="flex items-end gap-2">
      <span class="font-medium text-3xl">￥69.00</span>
      <span>月付</span>
    </div>
    <a href="/cart.php?a=add&pid=28" class="block">立即订购 (96 可用)</a>
  </div>
</div>
`;

const TUDCLOUD_HTML = `
<div class="packages">
  <div class="package" id="product121">
    <h4 class="package-title">SEA.PRE.1C1G</h4>
    <div class="package-qty">0 Available</div>
    <div class="package-price"><span class="price-amount">$8.00</span> USD Monthly</div>
    <div class="package-content">1 vCPU (AMD Ryzen 9 9900X) 1 GB DDR5 RAM 20 GB NVMe SSD 1000 GB bandwidth allocation 2 Gbps In</div>
    <div class="package-actions"><a href="/store/ddos-protected-ssd-premium-kvm-vps-seattle/1024mb" class="btn btn-primary">Order Now</a></div>
  </div>
  <div class="package" id="product122">
    <h4 class="package-title">SEA.PRE.2C2G</h4>
    <div class="package-qty">5 Available</div>
    <div class="package-price"><span class="price-amount">$11.00</span> USD Monthly</div>
    <div class="package-content">2 vCPU (AMD Ryzen 9 9900X) 2 GB DDR5 RAM 40 GB NVMe SSD 1500 GB bandwidth allocation 2 Gbps In</div>
    <div class="package-actions"><a href="/store/ddos-protected-ssd-premium-kvm-vps-seattle/2048mb" class="btn btn-primary">Order Now</a></div>
  </div>
</div>
`;

const ORANGEVPS_HTML = `
<div class="products">
  <div class="product clearfix" id="product312">
    <header><span id="product312-name">BF26-1</span><span class="qty">6 Available</span></header>
    <div class="product-desc">20 GB NVMe SSD 2 GB RAM DDR4 1 vCPU 1 TB Transfer Data 250 Mbps Bandwidth IPv4</div>
    <footer>
      <div class="product-pricing">Starting from <span class="price">$1.82 USD</span> Monthly</div>
      <a href="/store/vps-budget/bf26-1" class="btn btn-success btn-order-now">Order Now</a>
    </footer>
  </div>
  <div class="product clearfix" id="product313">
    <header><span id="product313-name">BF26-2</span><span class="qty">0 Available</span></header>
    <div class="product-desc">30 GB NVMe SSD 4 GB RAM DDR4 2 vCPU 2 TB Transfer Data 250 Mbps Bandwidth</div>
    <footer>
      <div class="product-pricing">Starting from <span class="price">$2.99 USD</span> Monthly</div>
      <a href="/store/vps-budget/bf26-2" class="btn btn-success btn-order-now disabled">Order Now</a>
    </footer>
  </div>
</div>
`;

describe('T0 WHMCS Provider Adapters', () => {
  it('parses HostDare in-stock and out-of-stock plans', async () => {
    const fetchHtml = vi.fn(async () => HOSTDARE_HTML);
    const adapter = new HostDareAdapter(fetchHtml);
    const results = await adapter.check();

    expect(fetchHtml).toHaveBeenCalledTimes(9);
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      provider: 'hostdare',
      productId: 'hostdare-106',
      planName: 'CSSD1',
      location: 'Los Angeles',
      cpu: '1 vCPU',
      ramMb: 1024,
      storageGb: 25,
      storageType: 'NVMe',
      bandwidthTb: 0.5,
      ipv4: true,
      ipv6: true,
      price: 6099,
      currency: 'USD',
      billingCycle: 'annually',
      inStock: true,
      orderUrl: 'https://bill.hostdare.com/store/premium-china-optimized-nvme-kvm/cssd1',
    });
    expect(results[1]).toMatchObject({
      productId: 'hostdare-107',
      inStock: false,
      bandwidthTb: 1,
    });
  });

  it('parses AkkoCloud using real pid from orderHref instead of positional card ID', async () => {
    const fetchHtml = vi.fn(async () => AKKOCLOUD_HTML);
    const adapter = new AkkoCloudAdapter(fetchHtml);
    const results = await adapter.check();

    expect(fetchHtml).toHaveBeenCalledTimes(3);
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      provider: 'akkocloud',
      productId: 'akkocloud-175',
      location: 'San Jose',
      cpu: '1 vCPU',
      ramMb: 1024,
      storageGb: 15,
      storageType: 'SSD',
      bandwidthTb: 0.8,
      price: 49900,
      currency: 'CNY',
      billingCycle: 'annually',
      inStock: true,
      orderUrl: 'https://www.akkocloud.com/cart.php?a=add&pid=175',
    });
    expect(results[1]).toMatchObject({
      productId: 'akkocloud-178',
      ramMb: 2048,
      storageGb: 20,
      storageType: 'NVMe',
      bandwidthTb: 1.5,
      price: 14999,
      billingCycle: 'monthly',
      inStock: false,
    });
  });

  it('parses Juhost Hong Kong plans and detects 0 Available as out of stock', async () => {
    const fetchHtml = vi.fn(async () => JUHOST_HTML);
    const adapter = new JuhostAdapter(fetchHtml);
    const results = await adapter.check();

    expect(fetchHtml).toHaveBeenCalledTimes(2);
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      provider: 'juhost',
      productId: 'juhost-22',
      planName: 'HK Global BGP Experience',
      location: 'Hong Kong',
      cpu: '1 vCPU',
      ramMb: 1024,
      storageGb: 20,
      bandwidthTb: 0.5,
      price: 390,
      currency: 'USD',
      billingCycle: 'monthly',
      inStock: true,
    });
    expect(results[1]).toMatchObject({
      productId: 'juhost-48',
      inStock: false,
    });
  });

  it('parses DigitalVirt Tailwind WHMCS cards with Chinese stock labels', async () => {
    const fetchHtml = vi.fn(async () => DIGITALVIRT_HTML);
    const adapter = new DigitalVirtAdapter(fetchHtml);
    const results = await adapter.check();

    expect(fetchHtml).toHaveBeenCalledTimes(14);
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      provider: 'digitalvirt',
      productId: 'digitalvirt-9',
      planName: 'LA 9929 L1-1C1G',
      location: 'Los Angeles',
      cpu: '1 vCPU',
      ramMb: 1024,
      storageGb: 20,
      storageType: 'NVMe',
      bandwidthTb: 1,
      price: 3900,
      currency: 'CNY',
      billingCycle: 'monthly',
      inStock: false,
      orderUrl: 'https://digitalvirt.com/cart.php?a=add&pid=9',
    });
    expect(results[1]).toMatchObject({
      productId: 'digitalvirt-28',
      planName: 'LA 9929 L2-2C2G',
      cpu: '2 vCPUs',
      ramMb: 2048,
      storageGb: 40,
      bandwidthTb: 2,
      price: 6900,
      inStock: true,
    });
  });

  it('parses Tudcloud Lagom WHMCS package cards', async () => {
    const fetchHtml = vi.fn(async () => TUDCLOUD_HTML);
    const adapter = new TudcloudAdapter(fetchHtml);
    const results = await adapter.check();

    expect(fetchHtml).toHaveBeenCalledTimes(4);
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      provider: 'tudcloud',
      productId: 'tudcloud-121',
      planName: 'SEA.PRE.1C1G',
      location: 'Seattle',
      cpu: '1 vCPU',
      ramMb: 1024,
      storageGb: 20,
      storageType: 'NVMe',
      bandwidthTb: 1,
      price: 800,
      currency: 'USD',
      billingCycle: 'monthly',
      inStock: false,
    });
    expect(results[1]).toMatchObject({
      productId: 'tudcloud-122',
      inStock: true,
      price: 1100,
    });
  });

  it('parses OrangeVPS standard WHMCS product cards', async () => {
    const fetchHtml = vi.fn(async () => ORANGEVPS_HTML);
    const adapter = new OrangeVPSAdapter(fetchHtml);
    const results = await adapter.check();

    expect(fetchHtml).toHaveBeenCalledTimes(4);
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      provider: 'orangevps',
      productId: 'orangevps-312',
      planName: 'BF26-1',
      cpu: '1 vCPU',
      ramMb: 2048,
      storageGb: 20,
      storageType: 'NVMe',
      bandwidthTb: 1,
      price: 182,
      currency: 'USD',
      billingCycle: 'monthly',
      inStock: true,
    });
    expect(results[1]).toMatchObject({
      productId: 'orangevps-313',
      inStock: false,
    });
  });

  it('fails closed when all categories return empty HTML', async () => {
    const emptyFetch = vi.fn(async () => '<html><body>Empty</body></html>');
    await expect(new HostDareAdapter(emptyFetch).check()).rejects.toThrow(/no parseable products/i);
    await expect(new AkkoCloudAdapter(emptyFetch).check()).rejects.toThrow(/no parseable products/i);
    await expect(new JuhostAdapter(emptyFetch).check()).rejects.toThrow(/no parseable products/i);
    await expect(new DigitalVirtAdapter(emptyFetch).check()).rejects.toThrow(/no parseable products/i);
    await expect(new TudcloudAdapter(emptyFetch).check()).rejects.toThrow(/no parseable products/i);
    await expect(new OrangeVPSAdapter(emptyFetch).check()).rejects.toThrow(/no parseable products/i);
  });
});
