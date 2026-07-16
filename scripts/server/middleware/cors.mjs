/**
 * Middleware CORS و rate limiting
 */
import { corsHeaders, json, getClientIp } from '../utils/http.mjs';

export function corsMiddleware(req, res, ctx) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      ...corsHeaders(ctx.corsOrigin, {
        'Access-Control-Allow-Methods': 'GET,HEAD,POST,PATCH,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'authorization,apikey,content-type,prefer,accept,x-client-info,x-session-token',
      }),
    });
    res.end();
    return true; // handled
  }
  return false;
}

export async function rateLimitMiddleware(req, ctx) {
  const { rateStore, isAuthRoute, AUTH_RATE_MAX, RATE_MAX, RATE_WINDOW_MS } = ctx;
  const ip = getClientIp(req);
  // session را از ctx می‌گیریم (قبلاً توسط authMiddleware ست شده)
  const sessionUserId = ctx.session?.userId || 'anon';
  const rlKey = `${ip}:${sessionUserId}:${isAuthRoute ? 'auth' : 'data'}`;
  const rl = await rateStore.check(rlKey, isAuthRoute ? AUTH_RATE_MAX : RATE_MAX, RATE_WINDOW_MS);
  if (!rl.ok) {
    return { blocked: true, response: { status: 429, message: 'تعداد درخواست‌ها بیش از حد مجاز است؛ کمی بعد دوباره تلاش کنید.', retryAfter: rl.retryAfter } };
  }
  return { blocked: false };
}
