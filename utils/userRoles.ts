/** نقش‌های دارای دسترسی مدیریت سیستم (تنظیمات، app_settings، coding_formats) */
const ADMIN_ROLES = new Set(['admin', 'super admin', 'administrator', 'مدیر سیستم']);

export function isAdminRole(role: string | null | undefined): boolean {
  return ADMIN_ROLES.has(String(role || '').trim().toLowerCase());
}

export function normalizeUserRole(role: string | null | undefined): string {
  const r = String(role || '').trim();
  if (isAdminRole(r)) return 'ADMIN';
  return r;
}
