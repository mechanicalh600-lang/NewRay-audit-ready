/** ادغام ترتیب ذخیره‌شده با ستون‌های فعلی — ستون‌های جدید در انتها */
export function mergeColumnOrder(savedOrder: string[], allKeys: string[]): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const key of savedOrder) {
    if (allKeys.includes(key) && !seen.has(key)) {
      merged.push(key);
      seen.add(key);
    }
  }
  for (const key of allKeys) {
    if (!seen.has(key)) merged.push(key);
  }
  return merged;
}

/** جابجایی یک کلید در آرایه ترتیب */
export function reorderColumnKeys(order: string[], fromKey: string, toKey: string): string[] {
  if (fromKey === toKey) return order;
  const fromIdx = order.indexOf(fromKey);
  const toIdx = order.indexOf(toKey);
  if (fromIdx < 0 || toIdx < 0) return order;
  const next = [...order];
  next.splice(fromIdx, 1);
  next.splice(toIdx, 0, fromKey);
  return next;
}
