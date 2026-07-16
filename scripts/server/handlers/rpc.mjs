/**
 * Handler RPC — فراخوانی توابع دیتابیس
 */
import { quoteId } from '../lib/sql-ident.mjs';
import { queryWithSession } from '../lib/db-session.mjs';
import { json } from '../utils/http.mjs';

export async function handleRpc(name, body, res, session, ctx) {
  const { pool, corsOrigin } = ctx;
  const params = Object.values(body || {});
  const placeholders = params.map((_, i) => `$${i + 1}`).join(', ');
  const sql = `SELECT ${quoteId(name)}(${placeholders}) AS result`;
  const { rows } = await queryWithSession(pool, session, sql, params);
  return json(res, 200, rows[0]?.result ?? null, {}, corsOrigin);
}
