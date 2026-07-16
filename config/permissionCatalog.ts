import { MENU_ITEMS_CORE } from './menuItemsCore';
import { BASE_INFO_MENU_ITEM } from './adminMenu';

export type PermissionDefinition = {
  key: string;
  label_fa: string;
  category: string;
  path?: string;
  sort_order: number;
};

type MenuLike = {
  id?: string;
  title: string;
  path?: string;
  submenu?: MenuLike[];
};

function walkMenu(
  items: MenuLike[],
  category: string,
  out: PermissionDefinition[],
  startOrder: number
): number {
  let order = startOrder;
  for (const item of items) {
    if (item.submenu?.length) {
      order = walkMenu(item.submenu, item.title, out, order);
      continue;
    }
    const path = item.path?.trim();
    if (!path || path === '#') continue;
    const key = `path:${path}`;
    if (out.some(p => p.key === key)) continue;
    out.push({
      key,
      label_fa: item.title,
      category,
      path,
      sort_order: order++,
    });
  }
  return order;
}

/** فهرست دسترسی‌های قابل تنظیم — از منوی برنامه استخراج می‌شود */
export function buildPermissionCatalog(): PermissionDefinition[] {
  const catalog: PermissionDefinition[] = [];
  let order = 0;

  for (const item of MENU_ITEMS_CORE) {
    if (item.submenu?.length) {
      order = walkMenu(item.submenu, item.title, catalog, order);
    } else if (item.path && item.path !== '#') {
      const key = `path:${item.path}`;
      if (!catalog.some(p => p.key === key)) {
        catalog.push({
          key,
          label_fa: item.title,
          category: 'منوی اصلی',
          path: item.path,
          sort_order: order++,
        });
      }
    }
  }

  order = walkMenu([BASE_INFO_MENU_ITEM], 'مدیریت اطلاعات پایه', catalog, order);

  const accessKey = 'path:/access-management';
  if (!catalog.some(p => p.key === accessKey)) {
    catalog.push({
      key: accessKey,
      label_fa: 'مدیریت دسترسی',
      category: 'تنظیمات سیستم',
      path: '/access-management',
      sort_order: order++,
    });
  }

  return catalog.sort((a, b) => a.sort_order - b.sort_order);
}

export const PERMISSION_CATALOG = buildPermissionCatalog();

export function permissionKeyForPath(path: string): string {
  return `path:${path}`;
}
