/** مسیرهای صفحهٔ لیست رکوردهای گزارش (دکمه بازگشت هدر → داشبورد) */
const EXCLUDED_REPORT_PATHS = new Set([
  '/reports',
  '/report-design',
  '/report-form-design',
  '/report-template-design',
  '/report-template-preview',
]);

function hasPathInSubmenu(submenu: { path?: string; submenu?: unknown[] }[], path: string): boolean {
  for (const item of submenu) {
    if (item.path === path) return true;
    if (item.submenu && hasPathInSubmenu(item.submenu as typeof submenu, path)) return true;
  }
  return false;
}

export function isReportRecordsPage(
  pathname: string,
  menuItems: { id?: string; submenu?: { path?: string; submenu?: unknown[] }[] }[]
): boolean {
  const path = pathname.split('?')[0];
  if (EXCLUDED_REPORT_PATHS.has(path)) return false;
  if (path.startsWith('/reports/')) return true;
  if (path.startsWith('/list-report')) return true;

  const reportsGroup = menuItems.find(item => item.id === 'reports-group');
  if (reportsGroup?.submenu && hasPathInSubmenu(reportsGroup.submenu, path)) {
    return true;
  }
  return false;
}
