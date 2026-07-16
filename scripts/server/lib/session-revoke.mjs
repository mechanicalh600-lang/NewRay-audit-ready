/**
 * حافظهٔ لغو نشست (session revocation) — در-process.
 * توکن‌های لغوشده تا انقضای JWT در یک Map نگهداری می‌شوند و سپس پاک می‌شوند.
 * این لایه امکان logout واقعی و لغو نشست پس از تغییر رمز را فراهم می‌کند.
 */
const revoked = new Map(); // token -> exp (seconds)

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

export function revokeToken(token, expSec) {
  if (!token) return;
  const exp = Number(expSec) || nowSec() + 8 * 3600;
  revoked.set(token, exp);
  if (revoked.size > 100000) sweep();
}

export function isRevoked(token) {
  if (!token) return false;
  const exp = revoked.get(token);
  if (exp === undefined) return false;
  if (exp < nowSec()) {
    revoked.delete(token);
    return false;
  }
  return true;
}

export function sweep() {
  const t = nowSec();
  let removed = 0;
  for (const [k, v] of revoked) {
    if (v < t) {
      revoked.delete(k);
      removed += 1;
    }
  }
  return removed;
}

export function revokedCount() {
  return revoked.size;
}

// پاکسازی دوره‌ای هر ۱۰ دقیقه
setInterval(() => sweep(), 10 * 60 * 1000).unref?.();
