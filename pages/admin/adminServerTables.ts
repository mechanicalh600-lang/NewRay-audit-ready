import type { EntityType } from './adminConfig';

/** جداول بزرگ — صفحه‌بندی سمت سرور (نه بارگذاری ۵۰k ردیف در مرورگر) */
export const ADMIN_SERVER_TABLES = new Set<EntityType>([
  'equipment',
  'parts',
  'personnel',
  'locations',
  'org_chart',
  'maintenance_plans',
  'checklist_items',
]);

export const ADMIN_SERVER_SEARCH_COLUMNS: Partial<Record<EntityType, string[]>> = {
  equipment: ['code', 'name', 'description'],
  parts: ['code', 'name'],
  personnel: ['personnel_code', 'full_name', 'unit'],
  locations: ['code', 'name'],
  org_chart: ['code', 'name'],
  maintenance_plans: ['code', 'name'],
  checklist_items: ['code', 'description'],
};

export function isAdminServerTable(tab: EntityType): boolean {
  return ADMIN_SERVER_TABLES.has(tab);
}
