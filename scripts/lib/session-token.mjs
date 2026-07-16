/**
 * JWT session tokens (HS256) — بدون وابستگی خارجی.
 */
import crypto from 'crypto';

const DEFAULT_TTL_MS = Number(process.env.LOCAL_API_SESSION_TTL_MS || 8 * 60 * 60 * 1000);

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

function b64urlJson(obj) {
  return b64url(JSON.stringify(obj));
}

export function sessionConfig() {
  const secret = (process.env.LOCAL_API_JWT_SECRET || '').trim();
  const ttlMs = DEFAULT_TTL_MS;
  const requireSession = process.env.LOCAL_API_REQUIRE_SESSION !== 'false' && secret.length >= 16;
  return { secret, ttlMs, requireSession, enabled: secret.length >= 16 };
}

export function signSession({ userId, username, role, mustChangePassword = false }) {
  const { secret, ttlMs } = sessionConfig();
  if (!secret || secret.length < 16) {
    throw new Error('LOCAL_API_JWT_SECRET must be at least 16 characters');
  }
  const header = b64urlJson({ alg: 'HS256', typ: 'JWT' });
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: userId,
    username,
    role,
    iat: now,
    exp: now + Math.floor(ttlMs / 1000),
  };
  if (mustChangePassword) payload.mcp = true;
  const body = b64urlJson(payload);
  const sig = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return { token: `${header}.${body}.${sig}`, expiresAt: (payload.exp - 60) * 1000 };
}

export function verifySession(token) {
  const { secret } = sessionConfig();
  if (!token || !secret) return null;
  const parts = String(token).split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  if (sig.length !== expected.length) return null;
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  } catch {
    return null;
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  const now = Math.floor(Date.now() / 1000);
  if (!payload.sub || !payload.exp || payload.exp < now) return null;
  return {
    userId: payload.sub,
    username: payload.username,
    role: payload.role,
    exp: payload.exp,
    mustChangePassword: payload.mcp === true,
  };
}
