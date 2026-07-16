/** هم‌ارز utils/userRoles.ts — برای اسکریپت‌های Node */
const ADMIN_ROLES = new Set(['admin', 'super admin', 'administrator', 'مدیر سیستم']);

export function isAdminRole(role) {
  return ADMIN_ROLES.has(String(role || '').trim().toLowerCase());
}
