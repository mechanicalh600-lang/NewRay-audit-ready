import { api } from '../apiClient';

export interface UserColumnPreferences {
  visibleKeys: string[];
  columnWidths: Record<string, number>;
  columnOrder: string[];
}

/** بارگذاری ترجیحات ستون‌های جدول از دیتابیس */
export async function fetchUserColumnPreferences(
  userId: string,
  pageKey: string
): Promise<UserColumnPreferences> {
  if (!userId) return { visibleKeys: [], columnWidths: {}, columnOrder: [] };
  const { data, error } = await api
    .from('user_column_preferences')
    .select('visible_column_keys, column_widths, column_order')
    .eq('user_id', userId)
    .eq('page_key', pageKey)
    .maybeSingle();

  if (error) return { visibleKeys: [], columnWidths: {}, columnOrder: [] };

  const keys = data?.visible_column_keys;
  const widths = data?.column_widths;
  const order = data?.column_order;

  return {
    visibleKeys: Array.isArray(keys) ? keys : [],
    columnWidths: widths && typeof widths === 'object' && !Array.isArray(widths)
      ? (widths as Record<string, number>)
      : {},
    columnOrder: Array.isArray(order) ? order.filter((k): k is string => typeof k === 'string') : [],
  };
}

/** ذخیره ترجیحات ستون (نمایش، عرض، ترتیب) */
export async function saveUserColumnPreferences(
  userId: string,
  pageKey: string,
  visibleKeys: string[],
  columnWidths?: Record<string, number>,
  columnOrder?: string[]
): Promise<void> {
  if (!userId) return;

  const row: Record<string, unknown> = {
    user_id: userId,
    page_key: pageKey,
    visible_column_keys: visibleKeys,
  };

  if (columnWidths !== undefined) {
    row.column_widths = columnWidths;
  }
  if (columnOrder !== undefined) {
    row.column_order = columnOrder;
  }

  const { error } = await api
    .from('user_column_preferences')
    .upsert(row, { onConflict: 'user_id,page_key' });

  if (error) throw error;
}

/** ذخیره فقط عرض ستون‌ها */
export async function saveUserColumnWidths(
  userId: string,
  pageKey: string,
  columnWidths: Record<string, number>
): Promise<void> {
  if (!userId) return;
  const existing = await fetchUserColumnPreferences(userId, pageKey);
  await saveUserColumnPreferences(
    userId,
    pageKey,
    existing.visibleKeys,
    columnWidths,
    existing.columnOrder
  );
}

/** ذخیره فقط ترتیب ستون‌ها */
export async function saveUserColumnOrder(
  userId: string,
  pageKey: string,
  columnOrder: string[]
): Promise<void> {
  if (!userId) return;
  const existing = await fetchUserColumnPreferences(userId, pageKey);
  await saveUserColumnPreferences(
    userId,
    pageKey,
    existing.visibleKeys,
    existing.columnWidths,
    columnOrder
  );
}
