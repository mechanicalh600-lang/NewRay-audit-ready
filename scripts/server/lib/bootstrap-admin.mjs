/** هم‌ارز config/bootstrapAdmin.ts — برای اسکریپت‌های Node */
export const BOOTSTRAP_ADMIN_USERNAME = 'admin';
export const BOOTSTRAP_ADMIN_PASSWORD = 'admin';

export function isBootstrapAdmin(username) {
  return String(username || '').trim().toLowerCase() === BOOTSTRAP_ADMIN_USERNAME;
}

export function defaultPasswordForAppUser(item) {
  if (isBootstrapAdmin(item.username)) return BOOTSTRAP_ADMIN_PASSWORD;
  if (item.personnel_code && item.personnel_code !== '---') return item.personnel_code;
  return '123456';
}
