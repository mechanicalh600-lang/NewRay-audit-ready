/**
 * Handlers Storage — آپلود و دانلود فایل
 */
import fs from 'fs';
import path from 'path';
import { json, readBody } from '../utils/http.mjs';

export async function handleStorageUpload(bucket, objectPath, req, res, session, ctx) {
  const { STORAGE_DIR, ALLOWED_STORAGE_BUCKETS, SESSION, corsOrigin } = ctx;
  if (!ALLOWED_STORAGE_BUCKETS.has(bucket)) {
    return json(res, 403, { message: `Bucket '${bucket}' مجاز نیست` }, {}, corsOrigin);
  }
  if (SESSION.requireSession && !session) {
    return json(res, 401, { message: 'نشست کاربر برای آپلود الزامی است.' }, {}, corsOrigin);
  }
  const dir = path.join(STORAGE_DIR, bucket);
  fs.mkdirSync(dir, { recursive: true });
  const safeName = objectPath.replace(/\\/g, '/').replace(/\.\./g, '');
  const full = path.join(dir, safeName);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const buf = await readBody(req);
  fs.writeFileSync(full, buf);
  return json(res, 200, { Key: safeName, path: safeName }, {}, corsOrigin);
}

export function handleStoragePublic(bucket, objectPath, res, ctx) {
  const { STORAGE_DIR, ALLOWED_STORAGE_BUCKETS, corsOrigin } = ctx;
  if (!ALLOWED_STORAGE_BUCKETS.has(bucket)) {
    return json(res, 403, { message: `Bucket '${bucket}' مجاز نیست` }, {}, corsOrigin);
  }
  const safeName = objectPath.replace(/\\/g, '/').replace(/\.\./g, '');
  const full = path.join(STORAGE_DIR, bucket, safeName);
  if (!fs.existsSync(full)) {
    return json(res, 404, { message: 'Object not found' }, {}, corsOrigin);
  }
  const ext = path.extname(full).toLowerCase();
  const types = {
    '.pdf': 'application/pdf',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
  };
  res.writeHead(200, {
    'Content-Type': types[ext] || 'application/octet-stream',
    'Access-Control-Allow-Origin': corsOrigin,
    'Access-Control-Expose-Headers': 'Content-Range, Retry-After',
  });
  fs.createReadStream(full).pipe(res);
}
