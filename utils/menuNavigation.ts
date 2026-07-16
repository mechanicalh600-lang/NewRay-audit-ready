/** مسیر منو را نرمال می‌کند؛ برای `#` یا خالی null برمی‌گرداند */
export function normalizeMenuPath(path?: string | null): string | null {
  const raw = String(path ?? '').trim();
  if (!raw || raw === '#') return null;
  return raw.startsWith('/') ? raw : `/${raw}`;
}

export type MenuTreeNode = {
  id?: string;
  submenu?: MenuTreeNode[];
};

/** شناسهٔ همهٔ گروه‌های قابل باز/بسته شدن (سطح اول و پوشه‌های تو در تو) */
export function collectExpandableMenuIds(items: MenuTreeNode[]): string[] {
  const ids: string[] = [];
  for (const item of items) {
    if (!item.submenu?.length || !item.id) continue;
    ids.push(item.id);
    for (const sub of item.submenu) {
      if (sub.submenu?.length && sub.id) ids.push(sub.id);
    }
  }
  return ids;
}

/** آیا مسیر فعلی داخل زیرمنوی این گره است؟ */
export function menuTreeContainsPath(items: MenuTreeNode[] | undefined, path: string): boolean {
  if (!items?.length) return false;
  for (const node of items) {
    const nodePath = normalizeMenuPath((node as { path?: string }).path);
    if (nodePath === path) return true;
    if (node.submenu && menuTreeContainsPath(node.submenu, path)) return true;
  }
  return false;
}

/** شناسه‌های زیرمنویی که باید برای مسیر فعلی باز باشند */
export function menuIdsToExpandForPath(items: MenuTreeNode[], path: string): string[] {
  const ids: string[] = [];
  for (const item of items) {
    if (!item.submenu?.length || !item.id) continue;
    if (menuTreeContainsPath(item.submenu, path)) {
      ids.push(item.id);
      for (const sub of item.submenu) {
        if (sub.submenu?.length && sub.id && menuTreeContainsPath(sub.submenu, path)) {
          ids.push(sub.id);
        }
      }
    }
  }
  return ids;
}
