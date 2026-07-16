/**
 * Middleware مدیریت خطا — تبدیل خطاهای Postgres به پیام فارسی
 */
import { json } from '../utils/http.mjs';

export function errorMiddleware(e, res, corsOrigin) {
  const requestId = Math.random().toString(36).slice(2, 10);
  console.error(`[req:${requestId}]`, e);

  const sqlState = e?.code || e?.sqlState;
  const constraint = e?.constraint || '';
  const column = e?.column || '';
  const detail = e?.detail || '';

  if (sqlState === '23505' || /duplicate key/i.test(String(detail))) {
    return json(res, 409, { message: 'این رکورد از قبل وجود دارد (مقدار تکراری).', code: 'DUPLICATE', constraint: String(constraint).replace(/[^a-zA-Z0-9_]/g, ''), requestId }, {}, corsOrigin);
  }
  if (sqlState === '23503') {
    return json(res, 400, { message: 'ارجاع به رکورد نامعتبر است (مقدار مرتبط یافت نشد).', code: 'FK_VIOLATION', constraint: String(constraint).replace(/[^a-zA-Z0-9_]/g, ''), requestId }, {}, corsOrigin);
  }
  if (sqlState === '23502') {
    return json(res, 400, { message: `فیلد «${column || 'نامشخص'}» الزامی است.`, code: 'REQUIRED', column: String(column).replace(/[^a-zA-Z0-9_]/g, ''), requestId }, {}, corsOrigin);
  }
  if (sqlState === '23514') {
    return json(res, 400, { message: 'مقدار واردشده مجاز نیست (نقض محدودیت).', code: 'CHECK_VIOLATION', constraint: String(constraint).replace(/[^a-zA-Z0-9_]/g, ''), requestId }, {}, corsOrigin);
  }
  if (sqlState === '42703' || /column .* does not exist/i.test(String(e?.message || ''))) {
    return json(res, 400, { message: 'فیلد نامعتبر در درخواست.', code: 'BAD_COLUMN', requestId }, {}, corsOrigin);
  }
  if (sqlState === '42P01') {
    return json(res, 400, { message: 'جدول موردنظر یافت نشد.', code: 'BAD_TABLE', requestId }, {}, corsOrigin);
  }
  if (sqlState === 'P0001' || e?.message?.includes('raised exception')) {
    const msg = String(e?.message || '').replace(/^ERROR:\s*/i, '').slice(0, 300);
    return json(res, 400, { message: msg || 'خطای اعتبارسنجی.', code: 'BUSINESS_RULE', requestId }, {}, corsOrigin);
  }

  return json(res, 500, { message: 'خطای داخلی سرور رخ داد.', requestId }, {}, corsOrigin);
}
