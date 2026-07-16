/** ادغام ترجیحات ذخیره‌شده با ستون‌های فعلی جدول (شامل ستون‌های جدید فرم) */
import { formatRegisteredAt } from './index';

export function mergeVisibleColumnKeys(
  savedKeys: string[],
  allColumnKeys: Set<string>,
  defaultVisibleKeys?: string[]
): Set<string> {
  const resolveDefaults = (): Set<string> => {
    if (defaultVisibleKeys?.length) {
      const picked = defaultVisibleKeys.filter(k => allColumnKeys.has(k));
      if (picked.length > 0) return new Set(picked);
    }
    return new Set(allColumnKeys);
  };

  if (!savedKeys.length) return resolveDefaults();

  const merged = new Set(savedKeys.filter(k => allColumnKeys.has(k)));
  if (merged.size === 0) return resolveDefaults();

  // فیلدهای جدید فرم که در پیش‌فرض visible هستند را به ترجیح کاربر اضافه کن
  if (defaultVisibleKeys?.length) {
    for (const key of defaultVisibleKeys) {
      if (allColumnKeys.has(key) && !savedKeys.includes(key)) merged.add(key);
    }
  }

  return merged;
}

/** پیش‌فرض نمایش از آرایه ستون‌های ثابت (صفحات legacy) */
export function defaultVisibleKeysFromColumns(
  columns: { sortKey?: string; header?: string }[]
): string[] {
  return columns
    .map((c, i) => (c.sortKey as string) || c.header || `col_${i}`)
    .filter(Boolean);
}

export const CREATED_AT_SORT_KEY = 'created_at';

/** ستون استاندارد «تاریخ ثبت» برای لیست رکوردها */
export function createdAtListColumn() {
  return {
    header: 'تاریخ ثبت',
    accessor: (row: Record<string, unknown>) => formatRegisteredAt(row.created_at as string | undefined),
    sortKey: CREATED_AT_SORT_KEY,
  };
}

/** اگر ستون تاریخ ثبت نبود، به انتهای لیست اضافه می‌کند */
export function appendCreatedAtColumn<T extends { sortKey?: string; header?: string }>(columns: T[]): T[] {
  const hasCreatedAt = columns.some(
    c => c.sortKey === CREATED_AT_SORT_KEY || c.header === 'تاریخ ثبت'
  );
  if (hasCreatedAt) return columns;
  return [...columns, createdAtListColumn() as unknown as T];
}
