function firstMatch(sources: readonly string[], pattern: RegExp): RegExpMatchArray | null {
  for (const source of sources) {
    if (!source) continue;
    const match = source.match(pattern);
    if (match) return match;
  }
  return null;
}

function compactUnit(amount: string, unit: string): string {
  return `${amount}${unit.toUpperCase()}`;
}

/**
 * Extract compact VPS specs (CPU / RAM / Storage / Port / Bandwidth / IP)
 * from an offer title and optional body text for Telegram notifications.
 */
export function extractOfferSpecs(title: string, body?: string | null): string | null {
  const sources = [title, body ?? ''].map((item) => item.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (sources.length === 0) return null;

  const parts: string[] = [];

  const cpuMatch = firstMatch(
    sources,
    /\b(\d{1,2})\s*(?:x\s*)?(vcpus?|vcores?|cores?|cpus?)\b|(\d{1,2})\s*核/i,
  );
  if (cpuMatch) {
    const count = cpuMatch[1] ?? cpuMatch[3];
    if (count) parts.push(`${count} vCPU`);
  }

  const ramMatch = firstMatch(
    sources,
    /\b(\d+(?:\.\d+)?)\s*(GB|MB)\s*(?:DDR[345]\s*)?(?:ECC\s*)?(?:RAM|Memory|内存)\b|\b(?:RAM|Memory)\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*(GB|MB)\b/i,
  );
  if (ramMatch) {
    const amount = ramMatch[1] ?? ramMatch[3];
    const unit = ramMatch[2] ?? ramMatch[4];
    if (amount && unit) parts.push(`${compactUnit(amount, unit)} RAM`);
  }

  const storageMatch = firstMatch(
    sources,
    /\b(\d+(?:\.\d+)?)\s*(TB|GB)\s*(?:RAID[\s-]*\d+\s*)?(NVMe|SSD|HDD|Storage|Disk)\b|\b(?:Storage|Disk|NVMe|SSD|HDD)\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*(TB|GB)\b/i,
  );
  if (storageMatch) {
    const amount = storageMatch[1] ?? storageMatch[4];
    const unit = storageMatch[2] ?? storageMatch[5];
    const kindRaw = storageMatch[3];
    const kind =
      kindRaw && !/^(?:storage|disk)$/i.test(kindRaw)
        ? kindRaw.toUpperCase() === 'NVME'
          ? 'NVMe'
          : kindRaw.toUpperCase()
        : 'SSD';
    if (amount && unit) parts.push(`${compactUnit(amount, unit)} ${kind}`);
  }

  const portMatch = firstMatch(
    sources,
    /\b(\d+(?:\.\d+)?)\s*(Gbps|Mbps)\b(?:\s*(?:Port|Network|Uplink|Link|带宽))?/i,
  );
  if (portMatch?.[1] && portMatch[2]) {
    const unit = portMatch[2].toLowerCase() === 'gbps' ? 'Gbps' : 'Mbps';
    parts.push(`${portMatch[1]}${unit}`);
  }

  const unmeteredMatch = firstMatch(
    sources,
    /\b(unmetered|unlimited)\s*(?:bandwidth|transfer|traffic|bw)\b|\b(?:bandwidth|transfer|traffic)\s*[:=-]?\s*(unmetered|unlimited)\b|无限流量/i,
  );
  if (unmeteredMatch) {
    parts.push('无限流量');
  } else {
    const bwMatch = firstMatch(
      sources,
      /\b(\d+(?:\.\d+)?)\s*(TB|GB)\s*(?:monthly\s*)?(?:bandwidth|transfer|traffic|bw|流量)\b|\b(?:bandwidth|transfer|traffic)\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*(TB|GB)\b/i,
    );
    if (bwMatch) {
      const amount = bwMatch[1] ?? bwMatch[3];
      const unit = bwMatch[2] ?? bwMatch[4];
      if (amount && unit) parts.push(`${compactUnit(amount, unit)}流量`);
    }
  }

  const combined = sources.join(' ');
  const noIpv4 = /\b(?:no\s+ipv4|without\s+ipv4|ipv6[\s-]+only)\b/i.test(combined);
  const hasIpv4 =
    !noIpv4 &&
    /\b(?:with\s+(?:dedicated\s+)?ipv4|dedicated\s+ipv4|ipv4\s*(?:included|available|[:=-]\s*(?:yes|[1-9]))|[1-9]\s*(?:x\s*)?ipv4)\b/i.test(
      combined,
    );
  const hasIpv6 = /\b(?:ipv6|\/(?:48|56|64)\s*ipv6)\b/i.test(combined);
  if (noIpv4) {
    parts.push('仅 IPv6');
  } else if (hasIpv4 && hasIpv6) {
    parts.push('IPv4+IPv6');
  } else if (hasIpv4) {
    parts.push('含 IPv4');
  }

  return parts.length > 0 ? parts.join(' / ') : null;
}
