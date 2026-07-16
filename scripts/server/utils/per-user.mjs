/**
 * توابع per-user scope — فیلتر خودکار برای جداول شخصی
 */
import { quoteId } from '../lib/sql-ident.mjs';
import { isAdminRole } from '../lib/admin-role.mjs';

const PER_USER_TABLES = {
  personal_notes: { column: 'user_id' },
  user_column_preferences: { column: 'user_id' },
  announcement_acknowledgments: { column: 'user_id' },
  cartable_item_reads: { column: 'user_id' },
};

const MESSAGES_TABLE = 'messages';

export function perUserScopeSql(table, session, params) {
  if (!session?.userId || isAdminRole(session.role)) return '';
  const uid = String(session.userId);
  if (table === MESSAGES_TABLE) {
    params.push(uid);
    params.push('ALL');
    params.push('GROUP');
    params.push(String(session.role || ''));
    params.push('USER');
    params.push(uid);
    const a = params.length - 5;
    const b = params.length - 4;
    const c = params.length - 3;
    const d = params.length - 2;
    const e = params.length - 1;
    const f = params.length;
    return (
      `(${quoteId('sender_id')}::text = $${a}::text` +
      ` OR ${quoteId('receiver_type')} = $${b}` +
      ` OR (${quoteId('receiver_type')} = $${c} AND ${quoteId('receiver_id')}::text = $${d}::text)` +
      ` OR (${quoteId('receiver_type')} = $${e} AND ${quoteId('receiver_id')}::text = $${f}::text))`
    );
  }
  const cfg = PER_USER_TABLES[table];
  if (!cfg) return '';
  params.push(uid);
  return `${quoteId(cfg.column)}::text = $${params.length}::text`;
}

export function enforcePerUserWrite(table, session, row) {
  if (!session?.userId || isAdminRole(session.role)) return row;
  if (table === MESSAGES_TABLE) {
    return { ...row, sender_id: String(session.userId) };
  }
  const cfg = PER_USER_TABLES[table];
  if (!cfg) return row;
  return { ...row, [cfg.column]: String(session.userId) };
}

export function stripPerUserColumnFromPatch(table, session, body) {
  if (!session?.userId || isAdminRole(session.role)) return body;
  if (table === MESSAGES_TABLE) {
    const { sender_id, ...rest } = body || {};
    return rest;
  }
  const cfg = PER_USER_TABLES[table];
  if (!cfg) return body;
  const { [cfg.column]: _drop, ...rest } = body || {};
  return rest;
}
