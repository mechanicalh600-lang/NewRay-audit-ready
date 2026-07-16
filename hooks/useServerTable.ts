import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, apiConfigured } from '../apiClient';
import { getSessionToken } from '../utils/sessionToken';

export interface ServerSort {
  key: string;
  direction: 'asc' | 'desc';
}

export type ServerFilterOp = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'ilike' | 'is';

export interface ServerFilter {
  column: string;
  op: ServerFilterOp;
  value: unknown;
}

export interface UseServerTableOptions {
  table: string;
  select?: string;
  searchColumns?: string[];
  initialSort?: ServerSort | null;
  initialPageSize?: number;
  baseFilters?: ServerFilter[];
  searchDebounceMs?: number;
  enabled?: boolean;
  serverColumnMap?: Record<string, string>;
  /** حداکثر ردیف در هر درخواست — برای pagination سمت سرور */
  maxRows?: number;
  /** اگر true باشد، pagination سمت سرور استفاده می‌شود (پیش‌فرض: true) */
  serverSidePagination?: boolean;
}

const EMPTY_FILTERS: ServerFilter[] = [];
const EMPTY_COLUMN_MAP: Record<string, string> = {};

function applyFilter(q: any, f: ServerFilter) {
  switch (f.op) {
    case 'eq': return q.eq(f.column, f.value);
    case 'neq': return q.neq(f.column, f.value);
    case 'gt': return q.gt(f.column, f.value);
    case 'gte': return q.gte(f.column, f.value);
    case 'lt': return q.lt(f.column, f.value);
    case 'lte': return q.lte(f.column, f.value);
    case 'ilike': return q.ilike(f.column, f.value);
    case 'is': return q.is(f.column, f.value);
    default: return q;
  }
}

export interface ServerTableResult<T> {
  rows: T[];
  total: number;
  loading: boolean;
  error: string | null;
  page: number;
  pageSize: number;
  sort: ServerSort | null;
  search: string;
  colSearch: Record<string, string>;
  setPage: (p: number) => void;
  setPageSize: (s: number) => void;
  setSearch: (v: string) => void;
  setColSearch: (key: string, v: string) => void;
  toggleSort: (key: string) => void;
  reload: () => void;
}

/**
 * واکشی لیست از API با pagination سمت سرور.
 *
 * 🔧 فاز ۵B: pagination واقعی سمت سرور (به‌جای fetch 15000 ردیف).
 * از `.range(offset, limit)` و `count: 'exact'` استفاده می‌کند.
 * سرور (local-api-server.mjs) از `Content-Range` هدر پشتیبانی می‌کند.
 */
export function useServerTable<T = Record<string, unknown>>(
  opts: UseServerTableOptions
): ServerTableResult<T> {
  const {
    table,
    select = '*',
    initialSort = null,
    baseFilters = EMPTY_FILTERS,
    enabled = true,
    serverColumnMap = EMPTY_COLUMN_MAP,
    initialPageSize = 50,
    serverSidePagination = true,
  } = opts;

  const tableRef = useRef(table);
  const selectRef = useRef(select.replace(/\s+/g, ''));
  const defaultSortRef = useRef(initialSort);
  const columnMapRef = useRef(serverColumnMap);
  const pageSizeRef = useRef(initialPageSize);
  const searchColumnsRef = useRef(opts.searchColumns || []);
  searchColumnsRef.current = opts.searchColumns || [];
  tableRef.current = table;
  selectRef.current = select.replace(/\s+/g, '');
  columnMapRef.current = serverColumnMap;
  pageSizeRef.current = initialPageSize;

  const mapCol = useCallback((key: string) => columnMapRef.current[key] ?? key, []);

  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<ServerSort | null>(() => defaultSortRef.current);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [search, setSearch] = useState('');
  const [colSearch, setColSearch] = useState<Record<string, string>>({});

  const baseFiltersKey = JSON.stringify(baseFilters);
  const sortKey = sort ? `${sort.key}:${sort.direction}` : '';
  const colSearchKey = JSON.stringify(colSearch);
  const reqIdRef = useRef(0);
  const hasRowsRef = useRef(false);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchRows = useCallback(async () => {
    if (!enabled) return;

    if (apiConfigured && !getSessionToken()) {
      setRows([]);
      setTotal(0);
      hasRowsRef.current = false;
      setError('نشست کاربر منقضی شده — لطفاً دوباره وارد شوید.');
      setLoading(false);
      return;
    }

    const reqId = ++reqIdRef.current;
    if (!hasRowsRef.current) setLoading(true);
    setError(null);

    try {
      let q: any = api.from(tableRef.current).select(selectRef.current, {
        count: 'exact',
      });

      // اعمال baseFilters
      for (const f of JSON.parse(baseFiltersKey) as ServerFilter[]) {
        q = applyFilter(q, f);
      }

      // اعمال colSearch (فیلتر ستونی)
      if (Object.keys(colSearch).length > 0) {
        for (const [col, val] of Object.entries(colSearch)) {
          if (val && val.trim()) {
            const mappedCol = mapCol(col);
            q = q.ilike(mappedCol, `%${val.trim()}%`);
          }
        }
      }

      // اعمال global search
      if (search && search.trim()) {
        const searchCols = searchColumnsRef.current;
        if (searchCols.length > 0) {
          const orParts = searchCols.map(c => `${mapCol(c)}.ilike.%${search.trim()}%`);
          q = q.or(orParts.join(','));
        }
      }

      // اعمال sort
      const order = sort ?? defaultSortRef.current;
      if (order) {
        q = q.order(mapCol(order.key), { ascending: order.direction === 'asc' });
      }

      // 🔧 فاز ۵B: pagination سمت سرور
      if (serverSidePagination) {
        const offset = (page - 1) * pageSize;
        q = q.range(offset, offset + pageSize - 1);
      } else {
        // fallback: fetch all (برای backward compatibility)
        q = q.limit(15000);
      }

      const { data, error: qErr, count } = await q;
      if (reqId !== reqIdRef.current) return;
      if (qErr) throw qErr;

      const next = (data || []) as T[];
      hasRowsRef.current = next.length > 0;
      setRows(next);
      setTotal(count ?? next.length);
    } catch (e: unknown) {
      if (reqId !== reqIdRef.current) return;
      setError(e instanceof Error ? e.message : String(e));
      if (!hasRowsRef.current) setRows([]);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, [enabled, baseFiltersKey, sortKey, colSearchKey, mapCol, page, pageSize, search, serverSidePagination]);

  useEffect(() => {
    void fetchRows();
  }, [fetchRows]);

  // reset to page 1 when filters/search/sort change
  useEffect(() => {
    setPage(1);
  }, [baseFiltersKey, sortKey, colSearchKey, search]);

  const toggleSort = useCallback((key: string) => {
    setSort((prev) => {
      if (prev?.key === key) {
        return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key, direction: 'asc' };
    });
  }, []);

  const handleSetPage = useCallback((p: number) => {
    setPage(p);
  }, []);

  const handleSetPageSize = useCallback((s: number) => {
    setPageSize(s);
    setPage(1);
  }, []);

  const handleSetSearch = useCallback((v: string) => {
    // debounce search
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setSearch(v);
    }, opts.searchDebounceMs ?? 300);
  }, [opts.searchDebounceMs]);

  const handleSetColSearch = useCallback((key: string, v: string) => {
    setColSearch(prev => ({ ...prev, [key]: v }));
  }, []);

  return useMemo(
    () => ({
      rows,
      total,
      loading,
      error,
      page,
      pageSize,
      sort,
      search,
      colSearch,
      setPage: handleSetPage,
      setPageSize: handleSetPageSize,
      setSearch: handleSetSearch,
      setColSearch: handleSetColSearch,
      toggleSort,
      reload: fetchRows,
    }),
    [rows, total, loading, error, sort, page, pageSize, search, colSearch, handleSetPage, handleSetPageSize, handleSetSearch, handleSetColSearch, toggleSort, fetchRows]
  );
}
