/**
 * توابع اعتبارسنجی — UUID، filters، write values
 */
import { quoteId, assertSafeIdent } from '../lib/sql-ident.mjs';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(val) {
  return typeof val === 'string' && UUID_RE.test(val);
}

export function isIdColumn(col) {
  return col === 'id' || col.endsWith('_id');
}

export function decodeVal(v) {
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (v === 'null') return null;
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

/**
 * اعتبارسنجی مقادیر فیلتر: اگر ستون uuid است ولی مقدار uuid نیست،
 * فیلتر را به شرط always-false تبدیل می‌کنیم.
 */
export function validateFilterValues(table, filters, columnTypeCache) {
  const colTypes = columnTypeCache.get(table);
  if (!colTypes) return filters;
  const out = [];
  for (const f of filters) {
    if (f.kind === 'cmp' || f.kind === 'in' || f.kind === 'is') {
      const colInfo = colTypes.get(f.col);
      if (colInfo && colInfo.data_type === 'uuid') {
        const vals = Array.isArray(f.val) ? f.val : [f.val];
        const validVals = vals.filter((v) => v == null || (typeof v === 'string' && UUID_RE.test(v)));
        if (validVals.length === 0) {
          out.push({ ...f, kind: 'cmp', op: '=', val: '__INVALID_UUID_PLACEHOLDER__', col: f.col });
          continue;
        }
        if (validVals.length !== vals.length) {
          out.push({ ...f, val: validVals.length === 1 ? validVals[0] : validVals });
          continue;
        }
      }
    }
    out.push(f);
  }
  return out;
}

/**
 * اعتبارسنجی مقادیر نوشتن (INSERT/UPDATE): اگر ستون uuid است ولی مقدار uuid نیست،
 * برای ستون‌های با DEFAULT فیلد را حذف می‌کنیم، برای بقیه null می‌کنیم.
 */
export function validateWriteValues(table, row, columnTypeCache) {
  const colTypes = columnTypeCache.get(table);
  if (!colTypes) return row;
  const out = { ...row };
  for (const [k, v] of Object.entries(out)) {
    const colInfo = colTypes.get(k);
    if (colInfo && colInfo.data_type === 'uuid') {
      if (v == null || v === '') {
        if (k === 'id' || colInfo.column_default) {
          delete out[k];
        } else {
          out[k] = null;
        }
        continue;
      }
      if (typeof v === 'string' && UUID_RE.test(v)) {
        continue;
      }
      console.warn(`[uuid-fix] table=${table} col=${k} value="${v}" is not a valid UUID`);
      if (k === 'id' || colInfo.column_default) {
        console.warn(`[uuid-fix] → dropping field "${k}" so DEFAULT applies`);
        delete out[k];
      } else {
        console.warn(`[uuid-fix] → setting "${k}" to NULL`);
        out[k] = null;
      }
    }
  }
  return out;
}
