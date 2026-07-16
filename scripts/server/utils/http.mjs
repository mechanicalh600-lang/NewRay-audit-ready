/**
 * توابع کمکی HTTP — response، CORS، body parsing
 */

export function corsHeaders(corsOrigin, extra = {}) {
  return {
    'Access-Control-Allow-Origin': corsOrigin,
    'Access-Control-Expose-Headers': 'Content-Range, Retry-After',
    // JSON پاسخ‌ها نباید به‌عنوان script/HTML تفسیر شوند (دفاع در برابر JSON hijacking و sniffing).
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    ...extra,
  };
}

export function json(res, status, body, extraHeaders = {}, corsOrigin = '*') {
  const payload = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...corsHeaders(corsOrigin, extraHeaders),
  });
  res.end(payload);
}

export function readBody(req, maxBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > maxBytes) {
        reject(new Error(`Request body exceeds ${maxBytes} bytes`));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function getClientIp(req) {
  const xf = req.headers['x-forwarded-for'];
  if (xf) return String(xf).split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

export function extractSessionToken(req) {
  const h = req.headers['x-session-token'];
  if (h) return String(Array.isArray(h) ? h[0] : h);
  return null;
}

export function extractApiKey(req) {
  const ak = req.headers['apikey'];
  if (ak) return String(Array.isArray(ak) ? ak[0] : ak);
  const auth = req.headers['authorization'] || '';
  const m = /^Bearer\s+(.+)$/i.exec(Array.isArray(auth) ? auth[0] : auth);
  return m ? m[1].trim() : '';
}
