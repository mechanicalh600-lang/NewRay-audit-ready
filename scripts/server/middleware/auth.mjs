/**
 * Middleware احراز هویت — اعتبارسنجی session و API key
 */
import { verifySession } from '../lib/session-token.mjs';
import { isRevoked } from '../lib/session-revoke.mjs';
import { extractSessionToken, extractApiKey } from '../utils/http.mjs';

export function authMiddleware(req, res, ctx) {
  const { SESSION, AUTH_ENABLED, API_KEY, isPublicStorage, isHealth, isAuthRoute } = ctx;
  const sessionToken = extractSessionToken(req);
  const session = sessionToken ? verifySession(sessionToken) : null;

  // بررسی لغو نشست
  if (sessionToken && session && isRevoked(sessionToken)) {
    return { blocked: true, response: { status: 401, message: 'نشست شما پایان یافته است؛ لطفاً دوباره وارد شوید.' } };
  }

  // گیت کلید دسترسی روی endpointهای داده
  if (AUTH_ENABLED && !isPublicStorage && !isHealth && !isAuthRoute) {
    if (extractApiKey(req) !== API_KEY) {
      return { blocked: true, response: { status: 401, message: 'کلید دسترسی نامعتبر است (apikey/Authorization).' } };
    }
  }

  // نشست‌های mustChangePassword فقط به تغییر رمز، /me و logout دسترسی دارند
  if (session?.mustChangePassword) {
    const pathname = ctx.pathname;
    const allowed = pathname === '/auth/v1/change-password'
      || pathname === '/auth/v1/me'
      || pathname === '/auth/v1/logout';
    if (!allowed) {
      return { blocked: true, response: { status: 403, message: 'برای ادامه، ابتدا رمز عبور خود را تغییر دهید.' } };
    }
  }

  return { blocked: false, session };
}
