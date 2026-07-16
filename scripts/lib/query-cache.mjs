/**
 * کش کوتاه‌مدت برای GETهای پرتکرار (مثلاً لیست تجهیزات)
 */
const store = new Map();

const DEFAULT_TTL_MS = Number(process.env.LOCAL_API_QUERY_CACHE_MS || 30_000);
const CACHED_TABLES = new Set(
  (process.env.LOCAL_API_CACHE_TABLES || 'equipment').split(',').map((s) => s.trim()).filter(Boolean)
);

export function shouldCacheTableGet(table, req) {
  if (!CACHED_TABLES.has(table)) return false;
  if (req.method !== 'GET') return false;
  const prefer = req.headers.prefer || '';
  if (prefer.includes('count=')) return false;
  return true;
}

export function cacheKey(table, sql, params) {
  return `${table}:${sql}:${JSON.stringify(params)}`;
}

export function getCached(key) {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }
  return entry.value;
}

export function setCached(key, value, ttlMs = DEFAULT_TTL_MS) {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
  if (store.size > 500) {
    const oldest = store.keys().next().value;
    if (oldest) store.delete(oldest);
  }
}

export function invalidateTable(table) {
  for (const key of store.keys()) {
    if (key.startsWith(`${table}:`)) store.delete(key);
  }
}
