/**
 * Middleware کنترل دسترسی — جداول، RPC، نقش‌ها
 */
import { isAdminRole } from '../lib/admin-role.mjs';
import { ALLOWED_TABLES, PUBLIC_READ_TABLES, ADMIN_WRITE_TABLES, ADMIN_ONLY_RPC } from '../lib/allowed-tables.mjs';

export function assertTableAccess(table, method, session, SESSION) {
  if (!ALLOWED_TABLES.has(table)) {
    return { ok: false, status: 403, message: `دسترسی به جدول '${table}' مجاز نیست` };
  }
  const write = method === 'POST' || method === 'PATCH' || method === 'DELETE';
  if (SESSION.requireSession) {
    if (!session) {
      const publicRead = method === 'GET' && PUBLIC_READ_TABLES.has(table);
      if (!publicRead) {
        return { ok: false, status: 401, message: 'نشست کاربر الزامی است (ابتدا وارد شوید).' };
      }
    }
  }
  if (write && ADMIN_WRITE_TABLES.has(table) && !isAdminRole(session?.role)) {
    return { ok: false, status: 403, message: 'این عملیات فقط برای مدیر سیستم مجاز است.' };
  }
  return { ok: true };
}

const PUBLIC_RPC = new Set(['login_app_user', 'change_app_user_password']);

export function assertRpcAccess(name, session, SESSION) {
  if (SESSION.requireSession && !session && !PUBLIC_RPC.has(name)) {
    return { ok: false, status: 401, message: 'نشست کاربر الزامی است.' };
  }
  if (ADMIN_ONLY_RPC.has(name) && !isAdminRole(session?.role)) {
    return { ok: false, status: 403, message: 'این RPC فقط برای مدیر سیستم مجاز است.' };
  }
  return { ok: true };
}
