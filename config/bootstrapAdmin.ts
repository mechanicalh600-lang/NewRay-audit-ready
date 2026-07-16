/** کاربر bootstrap سیستم — رمز ثابت تا زمان تغییر توسط خود کاربر */
export const BOOTSTRAP_ADMIN_USERNAME = 'admin';
export const BOOTSTRAP_ADMIN_PASSWORD = 'admin';

export function isBootstrapAdmin(username: string | null | undefined): boolean {
  return String(username || '').trim().toLowerCase() === BOOTSTRAP_ADMIN_USERNAME;
}

export function defaultPasswordForAppUser(item: {
  username?: string | null;
  personnel_code?: string | null;
}): string {
  if (isBootstrapAdmin(item.username)) return BOOTSTRAP_ADMIN_PASSWORD;
  if (item.personnel_code && item.personnel_code !== '---') return item.personnel_code;
  return '123456';
}
