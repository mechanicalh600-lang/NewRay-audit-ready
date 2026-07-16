/**
 * Handlers CRUD جداول — GET, POST, PATCH, DELETE
 */
import { quoteId, assertSafeIdent } from '../lib/sql-ident.mjs';
import { queryWithSession } from '../lib/db-session.mjs';
import { shouldCacheTableGet, cacheKey, getCached, setCached, invalidateTable } from '../lib/query-cache.mjs';
import { redactAppUserRows, prepareAppUserWrite, prepareAppUserWrites } from '../utils/app-users.mjs';
import { perUserScopeSql, enforcePerUserWrite, stripPerUserColumnFromPatch } from '../utils/per-user.mjs';
import { validateFilterValues, validateWriteValues } from '../utils/validators.mjs';
import { parseFilters, buildWhereClause, parseOrder, parseSelect, buildEmbedSql, parseConflictColumns, bindWriteValue, pickQueryVal } from '../utils/query-builder.mjs';
import { json } from '../utils/http.mjs';

async function getJsonColumns(pool, table, jsonColumnCache) {
  if (jsonColumnCache.has(table)) return jsonColumnCache.get(table);
  const { rows } = await pool.query(
    `SELECT column_name, data_type
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1 AND data_type IN ('json', 'jsonb')`,
    [table]
  );
  const map = new Map(rows.map((r) => [r.column_name, r.data_type]));
  jsonColumnCache.set(table, map);
  return map;
}

export async function handleTableGet(table, query, req, res, session, ctx) {
  const { pool, fkMap, jsonColumnCache, columnTypeCache, MAX_API_LIMIT, corsOrigin } = ctx;
  const selectRaw = pickQueryVal(query.select);
  const { cols, embeds } = parseSelect(selectRaw);

  const filters = validateFilterValues(table, parseFilters(query), columnTypeCache);
  const params = [];
  const where = buildWhereClause(filters, params, query.or);
  const scopeSql = perUserScopeSql(table, session, params);
  const fullWhere = scopeSql ? (where ? `${where} AND ${scopeSql}` : `WHERE ${scopeSql}`) : where;
  const order = parseOrder(pickQueryVal(query.order));
  let limit = pickQueryVal(query.limit);
  const offset = pickQueryVal(query.offset);
  if (limit != null && limit !== '') {
    limit = Math.min(Math.max(Number(limit) || 1, 1), MAX_API_LIMIT);
  }
  const headOnly = req.method === 'HEAD' || selectRaw === 'count';

  if (headOnly) {
    const countSql = `SELECT COUNT(*)::int AS c FROM ${quoteId(table)} t ${fullWhere}`;
    const { rows } = await queryWithSession(pool, session, countSql, params);
    const total = rows[0]?.c ?? 0;
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': corsOrigin,
      'Access-Control-Expose-Headers': 'Content-Range, Retry-After',
      'Content-Range': `0-${Math.max(total - 1, 0)}/${total}`,
    });
    res.end();
    return;
  }

  const selectParts = [];
  if (cols === '*') selectParts.push('t.*');
  else {
    const colList = cols.split(',').map((c) => c.trim()).filter(Boolean);
    colList.forEach((c) => assertSafeIdent(c, 'select column'));
    selectParts.push(`t.${colList.map((c) => quoteId(c)).join(', t.')}`);
  }
  for (const emb of embeds) selectParts.push(buildEmbedSql(table, emb, fkMap));
  const finalSelect = selectParts.join(', ');

  let sql = `SELECT ${finalSelect} FROM ${quoteId(table)} t ${fullWhere} ${order}`;
  if (limit) {
    params.push(Number(limit));
    sql += ` LIMIT $${params.length}`;
  }
  if (offset) {
    params.push(Number(offset));
    sql += ` OFFSET $${params.length}`;
  }

  const ck = shouldCacheTableGet(table, req) ? cacheKey(table, sql, params) : null;
  if (ck) {
    const hit = getCached(ck);
    if (hit) {
      const safeRows = redactAppUserRows(table, hit);
      return json(res, 200, safeRows, {}, corsOrigin);
    }
  }

  const { rows } = await queryWithSession(pool, session, sql, params);
  if (ck) setCached(ck, rows);
  const safeRows = redactAppUserRows(table, rows);
  const accept = req.headers.accept || '';
  if (accept.includes('application/vnd.pgrst.object+json')) {
    if (safeRows.length === 0) return json(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' }, {}, corsOrigin);
    if (safeRows.length > 1) return json(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' }, {}, corsOrigin);
    return json(res, 200, safeRows[0], {}, corsOrigin);
  }

  const prefer = req.headers.prefer || '';
  if (prefer.includes('count=')) {
    const countSql = `SELECT COUNT(*)::int AS c FROM ${quoteId(table)} t ${fullWhere}`;
    const whereParams = params.slice(0, params.length - (limit ? 1 : 0) - (offset ? 1 : 0));
    const { rows: cnt } = await queryWithSession(pool, session, countSql, whereParams);
    const total = cnt[0]?.c ?? safeRows.length;
    const from = offset ? Number(offset) : 0;
    const to = from + safeRows.length - 1;
    return json(res, 200, safeRows, {
      'Content-Range': `${from}-${Math.max(to, from)}/${total}`,
      'Access-Control-Expose-Headers': 'Content-Range',
    }, corsOrigin);
  }
  return json(res, 200, safeRows, {}, corsOrigin);
}

export async function handleTablePost(table, query, body, req, res, session, ctx) {
  const { pool, jsonColumnCache, columnTypeCache, corsOrigin } = ctx;
  let rows = Array.isArray(body) ? body : [body];
  if (!rows.length) return json(res, 400, { message: 'Empty body' }, {}, corsOrigin);
  if (table === 'app_users') {
    rows = await prepareAppUserWrites(rows);
  }
  rows = rows.map((r) => enforcePerUserWrite(table, session, r));
  if (columnTypeCache.has(table)) {
    rows = rows.map((r) => validateWriteValues(table, r, columnTypeCache));
  }
  const jsonCols = await getJsonColumns(pool, table, jsonColumnCache);
  const prefer = req.headers.prefer || '';
  const keys = Object.keys(rows[0]);
  keys.forEach((k) => assertSafeIdent(k, 'write column'));
  const params = [];
  const valueRows = rows.map((row) => {
    const placeholders = keys.map((k) => {
      const bound = bindWriteValue(row[k], jsonCols.get(k));
      params.push(bound.value);
      return `$${params.length}${bound.cast}`;
    });
    return `(${placeholders.join(', ')})`;
  });
  let sql = `INSERT INTO ${quoteId(table)} (${keys.map(quoteId).join(', ')}) VALUES ${valueRows.join(', ')}`;
  if (prefer.includes('resolution=merge-duplicates') || query.on_conflict) {
    const conflictCols = parseConflictColumns(query.on_conflict, keys[0]);
    const conflictSql = conflictCols.map(quoteId).join(', ');
    const conflictSet = new Set(conflictCols);
    const updates = keys.filter((k) => !conflictSet.has(k)).map((k) => `${quoteId(k)} = EXCLUDED.${quoteId(k)}`);
    if (updates.length) {
      sql += ` ON CONFLICT (${conflictSql}) DO UPDATE SET ${updates.join(', ')}`;
    } else {
      sql += ` ON CONFLICT (${conflictSql}) DO NOTHING`;
    }
  }
  sql += ' RETURNING *';
  const { rows: inserted } = await queryWithSession(pool, session, sql, params);
  invalidateTable(table);
  const safe = redactAppUserRows(table, inserted);
  const ret = prefer.includes('return=minimal') ? null : safe.length === 1 ? safe[0] : safe;
  return json(res, 201, ret ?? undefined, {}, corsOrigin);
}

export async function handleTablePatch(table, query, body, req, res, session, ctx) {
  const { pool, jsonColumnCache, columnTypeCache, corsOrigin } = ctx;
  let patchBody = body || {};
  if (table === 'app_users') {
    patchBody = await prepareAppUserWrite(patchBody);
  }
  patchBody = stripPerUserColumnFromPatch(table, session, patchBody);
  if (columnTypeCache.has(table)) {
    patchBody = validateWriteValues(table, patchBody, columnTypeCache);
  }
  const jsonCols = await getJsonColumns(pool, table, jsonColumnCache);
  const filters = validateFilterValues(table, parseFilters(query), columnTypeCache);
  const params = [];
  const sets = Object.entries(patchBody).map(([k, v]) => {
    const bound = bindWriteValue(v, jsonCols.get(k));
    params.push(bound.value);
    return `${quoteId(k)} = $${params.length}${bound.cast}`;
  });
  if (!sets.length) return json(res, 400, { message: 'No fields to update' }, {}, corsOrigin);
  const where = buildWhereClause(filters, params, query.or);
  const scopeSql = perUserScopeSql(table, session, params);
  const fullWhere = scopeSql ? (where ? `${where} AND ${scopeSql}` : `WHERE ${scopeSql}`) : where;
  const sql = `UPDATE ${quoteId(table)} t SET ${sets.join(', ')} ${fullWhere} RETURNING *`;
  const { rows } = await queryWithSession(pool, session, sql, params);
  invalidateTable(table);
  const prefer = req.headers.prefer || '';
  if (prefer.includes('return=minimal')) return json(res, 204, undefined, {}, corsOrigin);
  return json(res, 200, redactAppUserRows(table, rows), {}, corsOrigin);
}

export async function handleTableDelete(table, query, res, session, ctx) {
  const { pool, columnTypeCache, corsOrigin } = ctx;
  const filters = validateFilterValues(table, parseFilters(query), columnTypeCache);
  const params = [];
  const where = buildWhereClause(filters, params, query.or);
  const scopeSql = perUserScopeSql(table, session, params);
  const fullWhere = scopeSql ? (where ? `${where} AND ${scopeSql}` : `WHERE ${scopeSql}`) : where;
  const sql = `DELETE FROM ${quoteId(table)} t ${fullWhere} RETURNING *`;
  const { rows } = await queryWithSession(pool, session, sql, params);
  invalidateTable(table);
  return json(res, 200, redactAppUserRows(table, rows), {}, corsOrigin);
}
