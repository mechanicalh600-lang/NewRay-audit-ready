import { api } from '../apiClient';

const PAGE_SIZE = 1000;

export async function fetchAllPages(table: string, columns = '*'): Promise<any[]> {
  const all: any[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await api.from(table).select(columns).range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const chunk = data || [];
    all.push(...chunk);
    if (chunk.length < PAGE_SIZE) return all;
    from += PAGE_SIZE;
  }
}

const PERSONNEL_CACHE_TTL_MS = 2 * 60 * 1000;
let personnelCache: { data: any[]; ts: number } | null = null;

/** داده‌های مرجع — با pagination برای جداول بزرگ */
export async function fetchMasterData(table: string) {
  if (table === 'personnel') {
    const now = Date.now();
    if (
      personnelCache &&
      personnelCache.data.length > 0 &&
      !('org_unit_id' in personnelCache.data[0])
    ) {
      personnelCache = null;
    }
    if (personnelCache && now - personnelCache.ts < PERSONNEL_CACHE_TTL_MS) {
      return personnelCache.data;
    }
    try {
      const data = await fetchAllPages(table, 'id, full_name, personnel_code, unit, org_unit_id');
      personnelCache = { data: data || [], ts: now };
      return personnelCache.data;
    } catch {
      if (personnelCache) return personnelCache.data;
      return [];
    }
  }

  try {
    const data = await fetchAllPages(table);
    if (table === 'measurement_units' && data.length === 0) {
      // fall through to defaults
    } else {
      return data;
    }
  } catch {
    // silent fallback
  }

  if (table === 'measurement_units') {
    return [
      { id: '1', title: 'عدد' }, { id: '2', title: 'کیلوگرم' }, { id: '3', title: 'متر' },
      { id: '4', title: 'لیتر' }, { id: '5', title: 'دست' }, { id: '6', title: 'بسته' },
      { id: '7', title: 'شاخه' }, { id: '8', title: 'تن' },
    ];
  }
  return [];
}

export async function fetchMatrixCellQuery(table: string, op: 'count' | 'sum', column?: string): Promise<number> {
  try {
    if (op === 'count') {
      const { count, error } = await api.from(table).select('*', { count: 'exact', head: true });
      if (error) throw error;
      return count ?? 0;
    }
    if (op === 'sum' && column) {
      const { data, error } = await api.from(table).select(column).limit(10000);
      if (error) throw error;
      const rows = Array.isArray(data) ? data : [];
      return rows.reduce((acc, r) => acc + (Number(r?.[column]) || 0), 0);
    }
  } catch (e) {
    console.warn('fetchMatrixCellQuery failed:', table, op, e);
  }
  return 0;
}

export async function fetchMatrixCellCustomSql(sql: string): Promise<string> {
  try {
    if (!sql || !String(sql).trim()) return '';
    const { data, error } = await api.rpc('get_report_matrix_cell_value', { query_sql: String(sql).trim() });
    if (error) throw error;
    return data != null ? String(data) : '';
  } catch (e) {
    console.warn('fetchMatrixCellCustomSql failed:', e);
    return '';
  }
}
