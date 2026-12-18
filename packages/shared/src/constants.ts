export const RESTOCK_COOLDOWN_MS = 60 * 60 * 1000; // 60 min
export const CONSECUTIVE_CONFIRMS_REQUIRED = 2;
export const ADAPTER_DEGRADED_THRESHOLD = 5;
export const ADAPTER_PAUSED_THRESHOLD = ADAPTER_DEGRADED_THRESHOLD;
export const STALE_ADAPTER_MS = 30 * 60 * 1000; // 30 min
export const JITTER_FACTOR = 0.2; // ±20%

export const LOCATION_ALIASES: Record<string, string> = {
  lax: 'Los Angeles',
  la: 'Los Angeles',
  sjc: 'San Jose',
  fmt: 'Fremont',
  sea: 'Seattle',
  slc: 'Salt Lake City',
  dal: 'Dallas',
  chi: 'Chicago',
  mci: 'Kansas City',
  mia: 'Miami',
  nyc: 'New York',
  ny: 'New York',
  ash: 'Ashburn',
  ams: 'Amsterdam',
  fra: 'Frankfurt',
  zrh: 'Zurich',
  lon: 'London',
  par: 'Paris',
  vie: 'Vienna',
  dus: 'Düsseldorf',
  hkg: 'Hong Kong',
  hk: 'Hong Kong',
  sgp: 'Singapore',
  sg: 'Singapore',
  tyo: 'Tokyo',
  jp: 'Tokyo',
  nrt: 'Tokyo Narita',
  osa: 'Osaka',
  icn: 'Seoul',
  syd: 'Sydney',
  lux: 'Luxembourg',
  lu: 'Luxembourg',
  buf: 'Buffalo',
  lv: 'Las Vegas',
  mi: 'Miami',
  dc1: 'DC1',
  dc6: 'DC6 CN2 GIA-E',
  dc9: 'DC9 CN2 GIA',
  dc99: 'DC99',
};

export const REGION_MAP: Record<string, string> = {
  'Los Angeles': 'US West',
  'San Jose': 'US West',
  'Fremont': 'US West',
  'Seattle': 'US West',
  'Las Vegas': 'US West',
  'Salt Lake City': 'US West',
  'Spokane': 'US West',
  'DC1': 'US West',
  'DC6 CN2 GIA-E': 'US West',
  'DC9 CN2 GIA': 'US West',
  'DC99': 'US West',
  'Dallas': 'US Central',
  'Chicago': 'US Central',
  'Kansas City': 'US Central',
  'Miami': 'US East',
  'New York': 'US East',
  'Ashburn': 'US East',
  'Buffalo': 'US East',
  'Montreal': 'US East',
  'Amsterdam': 'Europe',
  'Dronten': 'Europe',
  'Frankfurt': 'Europe',
  'Falkenstein': 'Europe',
  'Düsseldorf': 'Europe',
  'Dusseldorf': 'Europe',
  'Zurich': 'Europe',
  'Vienna': 'Europe',
  'London': 'Europe',
  'Coventry': 'Europe',
  'Newcastle': 'Europe',
  'Paris': 'Europe',
  'Madrid': 'Europe',
  'Spain': 'Europe',
  'Luxembourg': 'Europe',
  'Stockholm': 'Europe',
  'Tallinn': 'Europe',
  'Sofia': 'Europe',
  'Hong Kong': 'Asia',
  'Singapore': 'Asia',
  'Tokyo': 'Asia',
  'Tokyo Narita': 'Asia',
  'Osaka': 'Asia',
  'Seoul': 'Asia',
  'Taipei': 'Asia',
  'Vietnam': 'Asia',
  'Malaysia': 'Asia',
  'Jakarta': 'Asia',
  'Sydney': 'Oceania',
};

const REGION_ORDER = ['Asia', 'US West', 'US Central', 'US East', 'Europe', 'Oceania', 'Other'] as const;
const REGION_BY_LOWER = new Map<string, string>(
  REGION_ORDER.map((region) => [region.toLowerCase(), region]),
);

/**
 * Map a free-text location (or an already-normalized region name) to a coarse region.
 */
export function resolveRegion(location: string): string {
  const trimmed = location.trim();
  if (!trimmed) return 'Other';

  const directRegion = REGION_BY_LOWER.get(trimmed.toLowerCase());
  if (directRegion) return directRegion;

  if (REGION_MAP[trimmed]) return REGION_MAP[trimmed]!;

  const aliased = LOCATION_ALIASES[trimmed.toLowerCase()];
  if (aliased && REGION_MAP[aliased]) return REGION_MAP[aliased]!;

  const lower = trimmed.toLowerCase();
  for (const [city, region] of Object.entries(REGION_MAP)) {
    if (lower.includes(city.toLowerCase())) return region;
  }

  if (
    /\b(hk|hong\s*kong|tokyo|osaka|japan|seoul|korea|singapore|taiwan|taipei|jakarta|indonesia|malaysia|vietnam|cambodia|thailand|philippines|manila)\b/i.test(
      trimmed,
    ) ||
    /香港|东京|大阪|日本|首尔|韩国|新加坡|台湾|台北|雅加达|马来西亚|越南|柬埔寨|泰国/.test(trimmed)
  ) {
    return 'Asia';
  }
  if (
    /\b(los\s*angeles|seattle|san\s*jose|las\s*vegas|fremont|salt\s*lake|spokane|california|oregon|dc1|dc6|dc9|dc99)\b/i.test(
      trimmed,
    ) ||
    /洛杉矶|圣何塞|西雅图|拉斯维加斯|弗里蒙特|美西/.test(trimmed)
  ) {
    return 'US West';
  }
  if (/\b(dallas|chicago|kansas\s*city|texas|midwest)\b/i.test(trimmed) || /达拉斯|芝加哥|美中/.test(trimmed)) {
    return 'US Central';
  }
  if (
    /\b(new\s*york|ashburn|miami|virginia|buffalo|new\s*jersey|atlanta|montreal)\b/i.test(trimmed) ||
    /纽约|迈阿密|水牛城|阿什本|美东/.test(trimmed)
  ) {
    return 'US East';
  }
  if (
    /\b(amsterdam|dronten|frankfurt|falkenstein|d[uü]sseldorf|zurich|vienna|london|paris|luxembourg|stockholm|tallinn|sofia|bulgaria|germany|switzerland|netherlands|austria|sweden|estonia|uk|united\s*kingdom|europe)\b/i.test(
      trimmed,
    ) ||
    /阿姆斯特丹|法兰克福|苏黎世|维也纳|伦敦|巴黎|卢森堡|索非亚|保加利亚|德国|荷兰|瑞士|英国|欧洲/.test(trimmed)
  ) {
    return 'Europe';
  }
  if (/\b(sydney|melbourne|australia|new\s*zealand|oceania)\b/i.test(trimmed) || /悉尼|澳大利亚|澳洲/.test(trimmed)) {
    return 'Oceania';
  }

  return 'Other';
}

export function listRegions(): readonly string[] {
  return REGION_ORDER;
}
