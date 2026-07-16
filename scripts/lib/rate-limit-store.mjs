/**
 * محدودسازی نرخ — حافظه محلی یا Redis اختیاری (چند instance API)
 */
const buckets = new Map();

export function createRateLimitStore() {
  const redisUrl = (process.env.LOCAL_API_REDIS_URL || '').trim();
  let redis = null;
  let redisReady = false;

  if (redisUrl) {
    import('ioredis')
      .then(({ default: Redis }) => {
        redis = new Redis(redisUrl, { maxRetriesPerRequest: 1, lazyConnect: true });
        return redis.connect();
      })
      .then(() => {
        redisReady = true;
        console.log('Rate limit: Redis connected');
      })
      .catch((e) => {
        console.warn('Rate limit: Redis unavailable, using memory —', e.message);
        redis = null;
      });
  }

  async function check(key, max, windowMs) {
    if (redisReady && redis) {
      const rk = `rl:${key}`;
      const count = await redis.incr(rk);
      if (count === 1) await redis.pexpire(rk, windowMs);
      const ttl = await redis.pttl(rk);
      return { ok: count <= max, retryAfter: Math.max(1, Math.ceil(ttl / 1000)) };
    }

    const now = Date.now();
    let b = buckets.get(key);
    if (!b || now >= b.resetAt) {
      b = { count: 0, resetAt: now + windowMs };
      buckets.set(key, b);
    }
    b.count++;
    return { ok: b.count <= max, retryAfter: Math.max(1, Math.ceil((b.resetAt - now) / 1000)) };
  }

  function sweep(windowMs) {
    const now = Date.now();
    for (const [k, b] of buckets) {
      if (now >= b.resetAt) buckets.delete(k);
    }
  }

  return { check, sweep };
}
