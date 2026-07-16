/**
 * توابع ساخت SQL — filters، where، order، embeds
 */
import { quoteId, assertSafeIdent } from '../lib/sql-ident.mjs';
import { isUuid, isIdColumn, decodeVal } from './validators.mjs';

const OP_MAP = {
  eq: '=',
  neq: '<>',
  gt: '>',
  gte: '>=',
  lt: '<',
  lte: '<=',
  like: 'LIKE',
  ilike: 'ILIKE',
};

function likePattern(val) {
  return typeof val === 'string' ? val.replace(/\*/g, '%') : val;
}

export function parseFilters(query, skip = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'or'])) {
  const filters = [];
  for (const [key, raw] of Object.entries(query)) {
    if (skip.has(key)) continue;
    assertSafeIdent(key, 'filter key');
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value == null) continue;
    if (value.startsWith('not.is.')) {
      const v = value.slice(7);
      if (v === 'null') filters.push({ col: key, kind: 'not_null' });
      continue;
    }
    if (value.startsWith('not.cs.')) {
      filters.push({ col: key, kind: 'not_cs', val: value.slice(7) });
      continue;
    }
    if (value.startsWith('cs.')) {
      filters.push({ col: key, kind: 'cs', val: value.slice(3) });
      continue;
    }
    let matched = false;
    for (const [op, sqlOp] of Object.entries(OP_MAP)) {
      const prefix = `${op}.`;
      if (value.startsWith(prefix)) {
        let v = decodeVal(value.slice(prefix.length));
        if (op === 'like' || op === 'ilike') v = likePattern(v);
        filters.push({ col: key, op: sqlOp, val: v, kind: 'cmp' });
        matched = true;
        break;
      }
    }
    if (matched) continue;
    if (value.startsWith('in.(') && value.endsWith(')')) {
      const inner = value.slice(4, -1);
      const vals = inner === '' ? [] : inner.split(',').map(decodeVal);
      filters.push({ col: key, op: 'IN', val: vals, kind: 'in' });
      continue;
    }
    if (value.startsWith('is.')) {
      const v = value.slice(3);
      filters.push({ col: key, op: 'IS', val: v === 'null' ? null : decodeVal(v), kind: 'is' });
    }
  }
  return filters;
}

function jsonbContainsValue(raw) {
  const v = decodeVal(raw);
  if (v.startsWith('{') && v.endsWith('}')) {
    const inner = v.slice(1, -1);
    return JSON.stringify([inner]);
  }
  return JSON.stringify(v);
}

function parseFilterExpr(expr, params) {
  const e = decodeVal(expr.trim());
  if (e.startsWith('and(') && e.endsWith(')')) {
    const inner = e.slice(4, -1);
    const parts = splitTopLevel(inner, ',');
    const sql = parts.map((p) => parseFilterExpr(p, params)).join(' AND ');
    return `(${sql})`;
  }
  const dot1 = e.indexOf('.');
  if (dot1 <= 0) return 'TRUE';
  const col = assertSafeIdent(e.slice(0, dot1), 'filter column');
  const rest = e.slice(dot1 + 1);
  const dot2 = rest.indexOf('.');
  if (dot2 <= 0) return 'TRUE';
  const op = rest.slice(0, dot2);
  const val = decodeVal(rest.slice(dot2 + 1));
  if (op === 'eq') {
    params.push(val);
    return `${quoteId(col)} = $${params.length}`;
  }
  if (op === 'like') {
    params.push(likePattern(val));
    return `${quoteId(col)}::text LIKE $${params.length}`;
  }
  if (op === 'ilike') {
    params.push(likePattern(val));
    return `${quoteId(col)}::text ILIKE $${params.length}`;
  }
  if (op === 'neq') {
    params.push(val);
    return `${quoteId(col)} <> $${params.length}`;
  }
  if (op === 'gt' || op === 'gte' || op === 'lt' || op === 'lte') {
    const sqlOp = { gt: '>', gte: '>=', lt: '<', lte: '<=' }[op];
    params.push(val);
    return `${quoteId(col)} ${sqlOp} $${params.length}`;
  }
  return 'TRUE';
}

export function splitTopLevel(s, sep) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === sep && depth === 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export function pickQueryVal(v) {
  if (Array.isArray(v)) return v.join(',');
  return v;
}

export function buildWhereClause(filters, params, orRaw) {
  const parts = [];
  for (const f of filters) {
    if (f.kind === 'in') {
      params.push(f.val);
      const vals = Array.isArray(f.val) ? f.val : [f.val];
      const idCol = isIdColumn(f.col);
      const allUuid = vals.every(isUuid);
      if (idCol && !allUuid) {
        parts.push(`${quoteId(f.col)}::text = ANY($${params.length}::text[])`);
      } else {
        parts.push(`${quoteId(f.col)} = ANY($${params.length})`);
      }
    } else if (f.kind === 'is') {
      if (f.val === null) parts.push(`${quoteId(f.col)} IS NULL`);
      else {
        params.push(f.val);
        parts.push(`${quoteId(f.col)} IS $${params.length}`);
      }
    } else if (f.kind === 'not_null') {
      parts.push(`${quoteId(f.col)} IS NOT NULL`);
    } else if (f.kind === 'cs') {
      params.push(jsonbContainsValue(f.val));
      parts.push(`${quoteId(f.col)}::jsonb @> $${params.length}::jsonb`);
    } else if (f.kind === 'not_cs') {
      params.push(jsonbContainsValue(f.val));
      parts.push(`NOT (${quoteId(f.col)}::jsonb @> $${params.length}::jsonb)`);
    } else {
      params.push(f.val);
      const idCol = isIdColumn(f.col);
      const useText =
        (f.op === 'ILIKE' || f.op === 'LIKE') ||
        (idCol && typeof f.val === 'string' && !isUuid(f.val));
      const lhs = useText ? `${quoteId(f.col)}::text` : quoteId(f.col);
      parts.push(`${lhs} ${f.op} $${params.length}`);
    }
  }
  if (orRaw) {
    const orVal = pickQueryVal(orRaw);
    const inner = orVal.startsWith('(') && orVal.endsWith(')') ? orVal.slice(1, -1) : orVal;
    const orParts = splitTopLevel(inner, ',').map((ex) => parseFilterExpr(ex, params));
    if (orParts.length) parts.push(`(${orParts.join(' OR ')})`);
  }
  return parts.length ? `WHERE ${parts.join(' AND ')}` : '';
}

export function parseOrder(orderRaw) {
  if (!orderRaw) return '';
  const items = (Array.isArray(orderRaw) ? orderRaw[0] : orderRaw).split(',');
  const parts = items.map((item) => {
    const [col, dir = 'asc'] = item.split('.');
    assertSafeIdent(col, 'order column');
    return `${quoteId(col)} ${dir.toLowerCase() === 'desc' ? 'DESC' : 'ASC'}`;
  });
  return parts.length ? `ORDER BY ${parts.join(', ')}` : '';
}

export function parseSelect(selectRaw) {
  const select = selectRaw || '*';
  if (select.trim() === '*') return { cols: '*', embeds: [] };
  const embeds = [];
  const re = /([a-zA-Z0-9_]+)\(([^)]+)\)/g;
  let m;
  while ((m = re.exec(select))) {
    embeds.push({ table: m[1], cols: m[2].split(',').map((s) => s.trim()).filter(Boolean) });
  }
  let cols = select.replace(re, '').replace(/,\s*,/g, ',').replace(/^,+|,+$/g, '').trim();
  if (!cols) {
    cols = '*';
  } else {
    const parts = cols.split(',').map((c) => c.trim()).filter(Boolean);
    if (parts.length === 0 || parts.every((p) => p === '*')) {
      cols = '*';
    } else {
      cols = parts.filter((p) => p !== '*').join(',');
      if (!cols) cols = '*';
    }
  }
  return { cols, embeds };
}

export function buildEmbedSql(mainTable, embed, fkMap) {
  const m2o = fkMap.get(`${mainTable}->${embed.table}`);
  if (m2o) {
    const objCols = embed.cols.map((c) => `'${c}', e.${quoteId(c)}`).join(', ');
    return `(SELECT json_build_object(${objCols}) FROM ${quoteId(embed.table)} e WHERE e.${quoteId(m2o.target_column)} = t.${quoteId(m2o.source_column)} LIMIT 1) AS ${quoteId(embed.table)}`;
  }
  const o2m = fkMap.get(`${mainTable}<-${embed.table}`);
  if (o2m) {
    const objCols = embed.cols.map((c) => `'${c}', e.${quoteId(c)}`).join(', ');
    return `(SELECT COALESCE(json_agg(json_build_object(${objCols})), '[]'::json) FROM ${quoteId(embed.table)} e WHERE e.${quoteId(o2m.source_column)} = t.${quoteId(o2m.target_column)}) AS ${quoteId(embed.table)}`;
  }
  return `NULL::json AS ${quoteId(embed.table)}`;
}

export function parseConflictColumns(raw, fallbackKey) {
  const value = pickQueryVal(raw) || fallbackKey || '';
  return String(value)
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
}

export function bindWriteValue(val, jsonType) {
  if (val === undefined) return { value: null, cast: '' };
  if (jsonType) {
    if (val === null) return { value: null, cast: '' };
    if (Array.isArray(val) || typeof val === 'object') {
      if (val instanceof Date) return { value: val, cast: '' };
      return { value: JSON.stringify(val), cast: jsonType === 'jsonb' ? '::jsonb' : '::json' };
    }
    if (typeof val === 'string') {
      return { value: val, cast: jsonType === 'jsonb' ? '::jsonb' : '::json' };
    }
  }
  return { value: val, cast: '' };
}
