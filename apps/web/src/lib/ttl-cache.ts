interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const MAX_CACHE_ENTRIES = 64;
const valueStore = new Map<string, CacheEntry<unknown>>();
const inflightStore = new Map<string, Promise<unknown>>();

function evictExpired(now: number): void {
  for (const [key, entry] of valueStore.entries()) {
    if (entry.expiresAt <= now) {
      valueStore.delete(key);
    }
  }
  while (valueStore.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = valueStore.keys().next().value;
    if (oldestKey === undefined) break;
    valueStore.delete(oldestKey);
  }
}

/**
 * Lightweight in-process TTL cache with single-flight deduplication.
 * Preserves native JS types (such as Date) without JSON serialization overhead.
 */
export async function withTtlCache<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  const cached = valueStore.get(key) as CacheEntry<T> | undefined;
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const inflight = inflightStore.get(key) as Promise<T> | undefined;
  if (inflight) {
    return inflight;
  }

  const pending = loader()
    .then((value) => {
      evictExpired(Date.now());
      valueStore.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    })
    .finally(() => {
      inflightStore.delete(key);
    });

  inflightStore.set(key, pending);
  return pending;
}
