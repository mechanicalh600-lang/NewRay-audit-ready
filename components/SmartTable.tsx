
import React, { useState, useEffect, useRef, useMemo, useDeferredValue } from 'react';
import { Search, Filter, Plus, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronDown, ChevronUp, ArrowUpDown, ArrowUp, ArrowDown, RefreshCw, Eye, Edit, Trash2, X, MoreVertical, FilterX, FileText, Columns3, CheckCircle, Circle, GripVertical } from 'lucide-react';
import { fetchUserColumnPreferences, saveUserColumnPreferences } from '../services/userColumnPreferences';
import { mergeVisibleColumnKeys } from '../utils/columnVisibility';
import { mergeColumnOrder, reorderColumnKeys } from '../utils/columnOrder';

interface Column<T> {
  header: string;
  accessor: (item: T) => React.ReactNode;
  sortKey?: keyof T | string; // Key to sort and filter by
}

/** کنترل‌های حالت سرور-ساید (صفحه‌بندی/جستجو/مرتب‌سازی روی دیتابیس) */
export interface ServerTableControls {
  total: number;
  page: number;
  pageSize: number;
  loading?: boolean;
  sort: { key: string; direction: 'asc' | 'desc' } | null;
  search: string;
  colSearch: Record<string, string>;
  onPageChange: (p: number) => void;
  onPageSizeChange: (s: number) => void;
  onSortChange: (key: string) => void;
  onSearchChange: (v: string) => void;
  onColSearchChange: (key: string, v: string) => void;
}

interface SmartTableProps<T> {
  data: T[];
  columns: Column<T>[];
  title: string;
  subtitle?: string; 
  icon?: React.ElementType;
  onAdd?: () => void;
  searchKeys?: (keyof T | string)[];
  extraActions?: React.ReactNode; 
  selectedIds?: string[]; 
  onSelect?: (ids: string[]) => void; 
  isLoading?: boolean; 
  onEdit?: (item: T) => void | Promise<void>;
  onDelete?: (item: T) => void | Promise<void>;
  onViewDetails?: (item: T) => void | Promise<void>;
  customRowActions?: (item: T) => React.ReactNode;
  filterContent?: React.ReactNode;
  /** کلید ذخیره ستون‌های قابل مشاهده (مثلاً نام صفحه) */
  columnVisibilityKey?: string;
  /** شناسه کاربر برای ذخیره در دیتابیس (اگر موجود باشد، ترجیحات در DB ذخیره می‌شود) */
  userId?: string | null;
  /** مرتب‌سازی اولیه جدول (پیش‌فرض: اولین ستون نزولی) */
  initialSort?: { key: string; direction: 'asc' | 'desc' };
  /** عرض پیش‌فرض ستون‌ها (key = sortKey) وقتی مقدار ذخیره‌شده وجود نداشته باشد */
  defaultColumnWidths?: Record<string, number>;
  /** ستون‌های پیش‌فرض قابل نمایش وقتی ترجیح کاربر در DB ذخیره نشده */
  defaultVisibleColumnKeys?: string[];
  /** اگر مقدار داشته باشد، جدول در حالت سرور-ساید کار می‌کند (data = صفحهٔ جاری) */
  server?: ServerTableControls;
}

export function SmartTable<T extends { id: string }>({ 
  data, 
  columns, 
  title, 
  subtitle,
  icon: Icon, 
  onAdd, 
  extraActions,
  selectedIds: controlledSelectedIds,
  onSelect,
  isLoading = false,
  onEdit,
  onDelete,
  onViewDetails,
  customRowActions,
  filterContent,
  columnVisibilityKey,
  userId,
  defaultColumnWidths = {},
  defaultVisibleColumnKeys,
  initialSort,
  server,
}: SmartTableProps<T>) {
  const isServer = !!server;
  const SELECT_COL_WIDTH = 56;
  const selectColClass =
    'smart-table-select-col p-0 w-[56px] min-w-[56px] max-w-[56px] align-middle bg-inherit';
  const dataColBorderClass = (idx: number) =>
    `border-l border-gray-200 dark:border-gray-600${idx === 0 ? ' border-r' : ''}`;
  
  const [globalSearch, setGlobalSearch] = useState('');
  // جستجو را غیرمسدودکننده می‌کند تا تایپ روی جدول‌های بزرگ کند نشود
  const deferredGlobalSearch = useDeferredValue(globalSearch);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  
  // Column Filters State
  const [colSearch, setColSearch] = useState<Record<string, string>>({});
  const [colCheckboxFilters, setColCheckboxFilters] = useState<Record<string, string[]>>({});
  const [activeMenuColumn, setActiveMenuColumn] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Column Visibility - راست‌کلیک روی هدر برای انتخاب ستون‌های قابل نمایش
  const getColKey = (col: Column<T>, idx: number) => col.sortKey as string || col.header || `col_${idx}`;
  const columnKeysFingerprint = useMemo(
    () => columns.map((c, i) => getColKey(c, i)).join('\0'),
    [columns]
  );
  const allColumnKeysList = useMemo(() => columns.map((c, i) => getColKey(c, i)), [columnKeysFingerprint]);
  const allColumnKeys = useMemo(() => new Set(allColumnKeysList), [allColumnKeysList]);

  const loadColumnOrderFromStorage = (): string[] => {
    if (!columnVisibilityKey || typeof localStorage === 'undefined') return [...allColumnKeysList];
    try {
      const saved = localStorage.getItem(`columnOrder_${columnVisibilityKey}`);
      if (saved) {
        const arr = JSON.parse(saved) as string[];
        return mergeColumnOrder(arr, allColumnKeysList);
      }
    } catch { /* ignore */ }
    return [...allColumnKeysList];
  };

  const [columnOrder, setColumnOrder] = useState<string[]>(loadColumnOrderFromStorage);
  const [dragColKey, setDragColKey] = useState<string | null>(null);
  const [dropColKey, setDropColKey] = useState<string | null>(null);

  const resolveDefaultVisibleKeys = (): Set<string> =>
    mergeVisibleColumnKeys([], allColumnKeys, defaultVisibleColumnKeys);

  const applySavedVisibleKeys = (savedKeys: string[]): Set<string> =>
    mergeVisibleColumnKeys(savedKeys, allColumnKeys, defaultVisibleColumnKeys);

  const loadFromLocalStorage = (): Set<string> => {
    if (!columnVisibilityKey || typeof localStorage === 'undefined') return resolveDefaultVisibleKeys();
    try {
      const saved = localStorage.getItem(`columnVisibility_${columnVisibilityKey}`);
      if (saved) {
        const arr = JSON.parse(saved) as string[];
        return applySavedVisibleKeys(arr);
      }
    } catch { /* ignore */ }
    return resolveDefaultVisibleKeys();
  };

  const [visibleColumnKeys, setVisibleColumnKeys] = useState<Set<string>>(loadFromLocalStorage);
  const [columnMenuOpen, setColumnMenuOpen] = useState(false);
  const [columnMenuPos, setColumnMenuPos] = useState({ x: 0, y: 0 });
  const columnMenuRef = useRef<HTMLDivElement>(null);

  const DEFAULT_COL_WIDTH = 150;
  const MIN_COL_WIDTH = 80;
  const MAX_COL_WIDTH = 400;
  const loadColumnWidths = (): Record<string, number> => {
    const merged = { ...defaultColumnWidths };
    if (!columnVisibilityKey || typeof localStorage === 'undefined') return merged;
    try {
      const saved = localStorage.getItem(`columnWidths_${columnVisibilityKey}`);
      if (saved) Object.assign(merged, JSON.parse(saved));
    } catch { /* ignore */ }
    return merged;
  };
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(loadColumnWidths);
  const [resizeState, setResizeState] = useState<{ key: string; colIndex: number; startX: number; startW: number } | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);

  const columnWidthsRef = useRef(columnWidths);
  columnWidthsRef.current = columnWidths;
  const visibleColumnKeysRef = useRef(visibleColumnKeys);
  visibleColumnKeysRef.current = visibleColumnKeys;
  const columnOrderRef = useRef(columnOrder);
  columnOrderRef.current = columnOrder;
  useEffect(() => {
    if (!resizeState) return;
    const cols = tableRef.current?.querySelectorAll('colgroup col');
    const colEl = cols && cols[resizeState.colIndex] ? cols[resizeState.colIndex] : null;

    const onMove = (e: MouseEvent) => {
      const delta = resizeState.startX - e.clientX;
      const newW = Math.max(MIN_COL_WIDTH, Math.min(MAX_COL_WIDTH, resizeState.startW + delta));
      if (colEl instanceof HTMLTableColElement) colEl.style.width = `${newW}px`;
      columnWidthsRef.current = { ...columnWidthsRef.current, [resizeState.key]: newW };
    };
    const onUp = () => {
      const finalW = columnWidthsRef.current[resizeState.key] ?? resizeState.startW;
      setColumnWidths(prev => ({ ...prev, [resizeState.key]: finalW }));
      setResizeState(null);
      if (columnVisibilityKey) {
        const merged = { ...loadColumnWidths(), ...columnWidthsRef.current };
        setColumnWidths(merged);
        persistColumnLayout([...visibleColumnKeysRef.current], columnOrderRef.current, merged);
      }
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    return () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp); };
  }, [resizeState, columnVisibilityKey, userId]);

  const getColWidthByKey = (key: string) =>
    columnWidths[key] ?? defaultColumnWidths[key] ?? DEFAULT_COL_WIDTH;

  const persistColumnLayout = (
    visibleKeys: string[],
    order: string[],
    widths: Record<string, number>
  ) => {
    if (userId && columnVisibilityKey) {
      saveUserColumnPreferences(userId, columnVisibilityKey, visibleKeys, widths, order).catch(() => {});
    }
    if (columnVisibilityKey && typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(`columnVisibility_${columnVisibilityKey}`, JSON.stringify(visibleKeys));
        localStorage.setItem(`columnOrder_${columnVisibilityKey}`, JSON.stringify(order));
        localStorage.setItem(`columnWidths_${columnVisibilityKey}`, JSON.stringify(widths));
      } catch { /* ignore */ }
    }
  };

  // بارگذاری از دیتابیس وقتی userId موجود است
  useEffect(() => {
    if (!userId || !columnVisibilityKey) {
      setVisibleColumnKeys(loadFromLocalStorage());
      setColumnOrder(loadColumnOrderFromStorage());
      return;
    }
    let cancelled = false;
    fetchUserColumnPreferences(userId, columnVisibilityKey).then(({ visibleKeys, columnWidths: savedWidths, columnOrder: savedOrder }) => {
      if (cancelled) return;
      setVisibleColumnKeys(applySavedVisibleKeys(visibleKeys));
      if (savedWidths && Object.keys(savedWidths).length) {
        setColumnWidths(prev => ({ ...prev, ...defaultColumnWidths, ...savedWidths }));
      }
      setColumnOrder(mergeColumnOrder(savedOrder, allColumnKeysList));
    }).catch(() => {
      if (!cancelled) {
        setVisibleColumnKeys(loadFromLocalStorage());
        setColumnOrder(loadColumnOrderFromStorage());
      }
    });
    return () => { cancelled = true; };
  }, [userId, columnVisibilityKey, columnKeysFingerprint, defaultVisibleColumnKeys?.join('|')]);

  // وقتی فرم/ستون‌ها عوض شد، ستون‌های جدید به منوی شخصی‌سازی اضافه شوند
  useEffect(() => {
    setVisibleColumnKeys(prev => applySavedVisibleKeys([...prev]));
    setColumnOrder(prev => mergeColumnOrder(prev.length ? prev : allColumnKeysList, allColumnKeysList));
  }, [columnKeysFingerprint, defaultVisibleColumnKeys?.join('|')]);

  const persistVisibility = (keys: string[]) => {
    persistColumnLayout(keys, columnOrderRef.current, columnWidthsRef.current);
  };

  const toggleColumnVisibility = (key: string) => {
    setVisibleColumnKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        if (next.size <= 1) return prev;
        next.delete(key);
      } else next.add(key);
      persistVisibility([...next]);
      return next;
    });
  };

  const selectAllColumns = () => {
    const all = [...allColumnKeys];
    setVisibleColumnKeys(new Set(all));
    persistVisibility(all);
  };

  const columnsWithKeys = useMemo(
    () => columns.map((col, idx) => ({ col, key: getColKey(col, idx) })),
    [columnKeysFingerprint]
  );

  const orderedColumnsWithKeys = useMemo(() => {
    const order = mergeColumnOrder(columnOrder.length ? columnOrder : allColumnKeysList, allColumnKeysList);
    const byKey = new Map(columnsWithKeys.map(entry => [entry.key, entry]));
    return order.map(key => byKey.get(key)).filter((e): e is { col: Column<T>; key: string } => !!e);
  }, [columnsWithKeys, columnOrder, allColumnKeysList]);

  const displayColumnsWithKeys = useMemo(
    () => orderedColumnsWithKeys.filter(entry => visibleColumnKeys.has(entry.key)),
    [orderedColumnsWithKeys, visibleColumnKeys]
  );

  const handleColumnReorder = (fromKey: string, toKey: string) => {
    if (!fromKey || !toKey || fromKey === toKey) return;
    setColumnOrder(prev => {
      const base = mergeColumnOrder(prev.length ? prev : allColumnKeysList, allColumnKeysList);
      const next = reorderColumnKeys(base, fromKey, toKey);
      persistColumnLayout([...visibleColumnKeysRef.current], next, columnWidthsRef.current);
      return next;
    });
  };

  // Internal selection state
  const [internalSelectedIds, setInternalSelectedIds] = useState<string[]>([]);
  const selectedIds = controlledSelectedIds || internalSelectedIds;
  const handleSelectionChange = onSelect || setInternalSelectedIds;

  // Sorting State
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(() => {
      if (initialSort) return initialSort;
      const firstSortable = columns.find(c => c.sortKey);
      return firstSortable ? { key: firstSortable.sortKey as string, direction: 'desc' } : null;
  });

  // Helper to get nested value safely
  const getValue = (obj: any, path: string) => {
      if (!path) return '';
      return path.split('.').reduce((o, i) => (o ? o[i] : null), obj);
  };

  // Safe string conversion to avoid "Cannot convert object to primitive value"
  const toSafeString = (val: any): string => {
      try {
          if (val == null) return '';
          if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') return String(val);
          if (typeof val === 'object') return ''; // Skip objects for primitive contexts
          return String(val);
      } catch {
          return '';
      }
  };

  // Helper for deep recursive search
  const getDeepValues = (obj: any, _seen?: WeakSet<object>): string => {
      try {
          if (obj === null || obj === undefined) return '';
          if (typeof obj === 'string' || typeof obj === 'number' || typeof obj === 'boolean') return String(obj);
          if (Array.isArray(obj)) return obj.map(v => getDeepValues(v, _seen)).join(' ');
          if (typeof obj === 'object') {
              const seen = _seen || new WeakSet();
              if (seen.has(obj)) return '';
              seen.add(obj);
              try {
                  return Object.values(obj).map(v => getDeepValues(v, seen)).join(' ');
              } catch {
                  return '';
              }
          }
          return '';
      } catch {
          return '';
      }
  };

  // Close menu when clicking outside
  useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
          if (menuRef.current && !menuRef.current.contains(event.target as Node)) setActiveMenuColumn(null);
          if (columnMenuRef.current && !columnMenuRef.current.contains(event.target as Node)) setColumnMenuOpen(false);
      };
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // مقادیر یکتا فقط برای ستونی که منوی فیلترش باز است محاسبه می‌شود
  // (به‌جای پیمایش کل داده برای همهٔ ستون‌ها در هر رندر)
  const activeColumnUniqueValues = useMemo(() => {
      if (!activeMenuColumn) return [] as string[];
      const unique = new Set(data.map(item => toSafeString(getValue(item, activeMenuColumn))));
      return Array.from(unique).filter(Boolean).sort();
  }, [data, activeMenuColumn]);

  // Main Filtering Logic — useMemo به‌جای useEffect+setState (بدون رندر اضافه/فلیکر)
  // در حالت سرور، data همان صفحهٔ جاری است و پردازش کلاینت انجام نمی‌شود.
  const filteredData = useMemo(() => {
    if (isServer) return data;
    let res = data;

    // 1. Global Search (Deep Search)
    if (deferredGlobalSearch) {
      const lowerTerm = deferredGlobalSearch.toLowerCase();
      res = res.filter(item => getDeepValues(item).toLowerCase().includes(lowerTerm));
    }

    // 2. Column Text Search
    const colSearchKeys = Object.keys(colSearch).filter(k => colSearch[k]);
    if (colSearchKeys.length) {
      res = res.filter(item =>
        colSearchKeys.every(key =>
          toSafeString(getValue(item, key)).toLowerCase().includes(colSearch[key].toLowerCase())
        )
      );
    }

    // 3. Column Checkbox Filter
    const checkboxKeys = Object.keys(colCheckboxFilters).filter(k => colCheckboxFilters[k]?.length > 0);
    if (checkboxKeys.length) {
      res = res.filter(item =>
        checkboxKeys.every(key => colCheckboxFilters[key].includes(toSafeString(getValue(item, key))))
      );
    }

    // 4. Sort (روی کپی تا آرایهٔ ورودی mutate نشود)
    if (sortConfig) {
      res = [...res].sort((a: any, b: any) => {
        const aVal = getValue(a, sortConfig.key);
        const bVal = getValue(b, sortConfig.key);

        if (aVal === bVal) return 0;
        if (aVal === null || aVal === undefined) return 1;
        if (bVal === null || bVal === undefined) return -1;

        const aNum = Number(aVal);
        const bNum = Number(bVal);
        if (!isNaN(aNum) && !isNaN(bNum) && typeof aVal !== 'boolean' && typeof bVal !== 'boolean') {
             return sortConfig.direction === 'asc' ? aNum - bNum : bNum - aNum;
        }

        const comparison = toSafeString(aVal).localeCompare(toSafeString(bVal));
        return sortConfig.direction === 'asc' ? comparison : -comparison;
      });
    }

    return res;
  }, [isServer, data, deferredGlobalSearch, colSearch, colCheckboxFilters, sortConfig]);

  // با تغییر فیلتر/جستجو به صفحه اول برگرد (فقط حالت کلاینت)
  useEffect(() => {
    if (!isServer) setCurrentPage(1);
  }, [isServer, deferredGlobalSearch, colSearch, colCheckboxFilters, sortConfig]);

  // مرتب‌سازی مؤثر: در حالت سرور از کنترل‌های سرور خوانده می‌شود
  const effectiveSort = isServer ? server!.sort : sortConfig;

  // Handlers
  const handleSort = (key: string) => {
    if (isServer) { server!.onSortChange(key); return; }
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const clearAllFilters = () => {
      if (isServer) {
        server!.onSearchChange('');
        Object.keys(server!.colSearch).forEach(k => server!.onColSearchChange(k, ''));
        return;
      }
      setGlobalSearch('');
      setColSearch({});
      setColCheckboxFilters({});
  };

  const toggleCheckboxFilter = (columnKey: string, value: string) => {
      setColCheckboxFilters(prev => {
          const current = prev[columnKey] || [];
          if (current.includes(value)) {
              const filtered = current.filter(v => v !== value);
              return filtered.length > 0 ? { ...prev, [columnKey]: filtered } : { ...prev, [columnKey]: [] };
          } else {
              return { ...prev, [columnKey]: [...current, value] };
          }
      });
  };

  const selectAllCheckbox = (columnKey: string) => {
      const allValues = activeColumnUniqueValues;
      const currentSelected = colCheckboxFilters[columnKey] || [];
      
      if (currentSelected.length === allValues.length) {
          setColCheckboxFilters(prev => ({ ...prev, [columnKey]: [] })); // Deselect All
      } else {
          setColCheckboxFilters(prev => ({ ...prev, [columnKey]: allValues })); // Select All
      }
  };

  // Pagination — در حالت سرور از کنترل‌های سرور استفاده می‌شود
  const effPageSize = isServer ? server!.pageSize : rowsPerPage;
  const totalRecords = isServer ? server!.total : filteredData.length;
  const totalPages = Math.ceil(totalRecords / effPageSize) || 1;
  // اگر بعد از تغییر داده، صفحه جاری از کل صفحات بیشتر شد، اصلاح کن (فقط کلاینت)
  useEffect(() => {
    if (!isServer && currentPage > totalPages) setCurrentPage(totalPages);
  }, [isServer, totalPages, currentPage]);
  const safePage = isServer ? server!.page : Math.min(currentPage, totalPages);
  const start = (safePage - 1) * effPageSize;
  const end = start + effPageSize;
  // در حالت سرور، data همان صفحهٔ جاری است؛ در کلاینت برش می‌زنیم
  const paginatedData = isServer ? data : filteredData.slice(start, end);

  const goToPage = (p: number) => {
    if (isServer) server!.onPageChange(p);
    else setCurrentPage(p);
  };

  const handlePageInput = (e: React.ChangeEvent<HTMLInputElement>) => {
      let page = parseInt(e.target.value);
      if (isNaN(page) || page < 1) page = 1;
      if (page > totalPages) page = totalPages;
      goToPage(page);
  };

  const changePageSize = (s: number) => {
    if (isServer) server!.onPageSizeChange(s);
    else { setRowsPerPage(s); setCurrentPage(1); }
  };

  // Selection Logic — در حالت سرور فقط صفحهٔ جاری انتخاب می‌شود
  const handleSelectAll = () => {
    const pool = isServer ? data : filteredData;
    if (pool.length > 0 && pool.every(i => selectedIds.includes(i.id))) {
      handleSelectionChange(selectedIds.filter(id => !pool.some(i => i.id === id)));
    } else {
      const ids = new Set([...selectedIds, ...pool.map(i => i.id)]);
      handleSelectionChange([...ids]);
    }
  };

  const handleSelectOne = (id: string) => {
    if (selectedIds.includes(id)) {
        handleSelectionChange(selectedIds.filter(i => i !== id));
    } else {
        handleSelectionChange([...selectedIds, id]);
    }
  };

  const colSpan = displayColumnsWithKeys.length + 1 + (customRowActions ? 1 : 0); // +1 Checkbox, +1 Actions

  const handleHeaderContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setColumnMenuPos({ x: e.clientX, y: e.clientY });
    setColumnMenuOpen(true);
  };
  const hasActiveFilters = isServer
    ? (server!.search || Object.keys(server!.colSearch).some(k => server!.colSearch[k]))
    : (globalSearch || Object.keys(colSearch).some(k => colSearch[k]) || Object.keys(colCheckboxFilters).some(k => colCheckboxFilters[k]?.length > 0));
  const loadingState = isLoading || (isServer && server!.loading);
  // آیا همهٔ ردیف‌های قابل‌مشاهده انتخاب شده‌اند؟
  const allVisibleSelected = paginatedData.length > 0 && paginatedData.every(i => selectedIds.includes(i.id));

  return (
    <div className="space-y-2">
       {/* Header */}
       <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-2">
          {Icon && <div className="bg-white dark:bg-gray-800 p-2 rounded-lg shadow-sm"><Icon className="w-6 h-6 text-primary" /></div>}
          <div>
              <h1 className="text-2xl font-bold text-gray-800 dark:text-white">{title}</h1>
              {subtitle ? (
                  <p className="text-xs text-gray-500 mt-1">{subtitle}</p>
              ) : (
                  title && <p className="text-xs text-gray-500 mt-1">مدیریت لیست {title}</p>
              )}
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div className="p-4 flex flex-col md:flex-row items-center gap-4 justify-between">
            <div className="relative flex-1 w-full md:max-w-md">
                <Search className="absolute right-3 top-2.5 w-5 h-5 text-gray-400" />
                <input 
                  type="text" 
                  placeholder="جستجو در کل جدول..." 
                  value={isServer ? server!.search : globalSearch}
                  onChange={(e) => isServer ? server!.onSearchChange(e.target.value) : setGlobalSearch(e.target.value)}
                  className="w-full pr-10 pl-4 py-2 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg outline-none focus:ring-2 focus:ring-primary transition-all"
                />
            </div>
            
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
               {extraActions}

              {/* Filter - بلافاصله بعد از بروزرسانی (مطابق سایر صفحات) */}
              {filterContent && (
                  <button 
                    onClick={() => setIsFilterPanelOpen(!isFilterPanelOpen)}
                    className={`p-2 rounded-lg border transition ${isFilterPanelOpen ? 'bg-primary/10 border-primary text-primary' : 'bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600 text-gray-500'}`} 
                    title="فیلترهای پیشرفته"
                  >
                     <Filter className="w-5 h-5" />
                  </button>
              )}
               
               {onAdd && (
                  <button 
                  onClick={onAdd}
                  className="p-2 bg-cyan-50 text-cyan-600 rounded-lg hover:bg-cyan-100 transition"
                  title="ثبت جدید"
                  >
                      <Plus className="w-5 h-5" />
                  </button>
              )}
              
              {/* Clear Filters Button */}
              {hasActiveFilters && (
                  <button 
                    onClick={clearAllFilters}
                    className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition border border-red-100"
                    title="پاکسازی تمام فیلترها"
                  >
                      <FilterX className="w-5 h-5" />
                  </button>
              )}
              <button
                onClick={(e) => { setColumnMenuPos({ x: e.clientX, y: e.clientY }); setColumnMenuOpen(true); }}
                className="p-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-600 transition"
                title="ستون‌های قابل نمایش"
              >
                <Columns3 className="w-5 h-5" />
              </button>
            </div>
        </div>
        
        {/* Advanced Filter Panel */}
        {isFilterPanelOpen && filterContent && (
            <div className="bg-gray-50 dark:bg-gray-900 border-t border-gray-100 dark:border-gray-700 p-4 animate-fadeIn">
                {filterContent}
            </div>
        )}
      </div>

      {/* Column Visibility Menu - راست‌کلیک روی هدر */}
      {columnMenuOpen && (
        <div
          ref={columnMenuRef}
          className="fixed z-[100] bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-600 py-2 min-w-[200px] animate-fadeIn"
          style={{ left: columnMenuPos.x, top: columnMenuPos.y }}
        >
          <div className="flex items-center justify-between px-3 py-2 border-b dark:border-gray-700">
            <span className="text-xs font-bold text-gray-600 dark:text-gray-400 flex items-center gap-2">
              <Columns3 className="w-4 h-4" />
              ستون‌های قابل نمایش
            </span>
            <button
              type="button"
              onClick={selectAllColumns}
              className="text-[10px] text-blue-500 hover:underline"
            >
              همه
            </button>
          </div>
          <div className="max-h-64 overflow-y-auto py-2 custom-scrollbar">
            {orderedColumnsWithKeys.map(({ col, key }) => {
              const isVisible = visibleColumnKeys.has(key);
              return (
                <label
                  key={key}
                  className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer text-sm"
                >
                  <input
                    type="checkbox"
                    checked={isVisible}
                    onChange={() => toggleColumnVisibility(key)}
                    className="rounded text-primary focus:ring-primary w-4 h-4"
                  />
                  <span>{col.header}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm overflow-hidden border border-gray-100 dark:border-gray-700 relative">
          <div className={`overflow-x-auto min-h-[520px] ${resizeState ? 'select-none' : ''}`} style={resizeState ? { cursor: 'col-resize' } : undefined}>
              <table ref={tableRef} className="data-records-table w-full text-right text-sm border-collapse" style={{ tableLayout: 'fixed' }}>
                  <colgroup>
                      <col style={{ width: SELECT_COL_WIDTH, minWidth: SELECT_COL_WIDTH }} />
                      {displayColumnsWithKeys.map(({ col, key: colKey }, idx) => (
                          <col key={colKey} style={{ width: getColWidthByKey(colKey) }} />
                      ))}
                  </colgroup>
                  <thead className="reports-table-header text-gray-800 dark:text-gray-200 font-medium shadow-sm" onContextMenu={handleHeaderContextMenu}>
                      {/* Header Row 1: Titles & Controls */}
                      <tr className="cursor-context-menu" title="راست‌کلیک برای انتخاب ستون‌های قابل نمایش">
                          <th rowSpan={2} className={selectColClass}>
                              <div className="flex items-center justify-center py-2.5 px-2 w-full h-full">
                                <button
                                  type="button"
                                  onClick={handleSelectAll}
                                  className={`inline-flex shrink-0 items-center justify-center focus:outline-none rounded-full p-0.5 ${allVisibleSelected ? 'text-green-600 bg-green-50 dark:bg-green-900/20' : 'text-gray-400 hover:text-green-600'}`}
                                  aria-pressed={allVisibleSelected}
                                  title={allVisibleSelected ? 'لغو انتخاب همه' : 'انتخاب همه'}
                                >
                                  {allVisibleSelected ? (
                                    <CheckCircle className="w-5 h-5" />
                                  ) : (
                                    <Circle className="w-5 h-5" />
                                  )}
                                </button>
                              </div>
                          </th>
                          {displayColumnsWithKeys.map(({ col, key: colKey }, idx) => {
                              const isFilterActive = col.sortKey && colCheckboxFilters[col.sortKey as string]?.length > 0;
                              const w = getColWidthByKey(colKey);
                              const isDropTarget = dropColKey === colKey && dragColKey !== colKey;
                              return (
                                <th
                                  key={colKey}
                                  className={`px-3 pt-3 pb-0.5 whitespace-nowrap ${dataColBorderClass(idx)} last:border-l-0 relative group ${isDropTarget ? 'bg-primary/10 ring-2 ring-inset ring-primary/40' : ''}`}
                                  style={{ width: w, minWidth: MIN_COL_WIDTH, maxWidth: MAX_COL_WIDTH }}
                                  onDragOver={(e) => { e.preventDefault(); setDropColKey(colKey); }}
                                  onDragLeave={() => { if (dropColKey === colKey) setDropColKey(null); }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    const fromKey = e.dataTransfer.getData('text/plain') || dragColKey;
                                    if (fromKey) handleColumnReorder(fromKey, colKey);
                                    setDragColKey(null);
                                    setDropColKey(null);
                                  }}
                                >
                                    <div className="flex items-center justify-between gap-1">
                                        <button
                                          type="button"
                                          draggable
                                          onDragStart={(e) => {
                                            e.dataTransfer.setData('text/plain', colKey);
                                            e.dataTransfer.effectAllowed = 'move';
                                            setDragColKey(colKey);
                                          }}
                                          onDragEnd={() => { setDragColKey(null); setDropColKey(null); }}
                                          className="shrink-0 p-0.5 rounded text-gray-300 hover:text-gray-500 dark:hover:text-gray-300 cursor-grab active:cursor-grabbing"
                                          title="کشیدن برای جابجایی ستون"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <GripVertical className="w-3.5 h-3.5" />
                                        </button>
                                        <div 
                                            className={`flex items-center gap-1 cursor-pointer select-none flex-1 min-w-0 ${col.sortKey ? 'hover:text-primary' : ''}`}
                                            onClick={() => col.sortKey && handleSort(col.sortKey as string)}
                                        >
                                            <span className="truncate">{col.header}</span>
                                            {col.sortKey && (
                                                <span className="text-gray-400 shrink-0">
                                                    {effectiveSort?.key === col.sortKey ? (
                                                        effectiveSort.direction === 'asc' ? <ArrowUp className="w-3 h-3"/> : <ArrowDown className="w-3 h-3"/>
                                                    ) : (
                                                        <ArrowUpDown className="w-3 h-3 opacity-30"/>
                                                    )}
                                                </span>
                                            )}
                                        </div>
                                        
                                        {col.sortKey && !isServer && (
                                            <div className="relative shrink-0">
                                                <button 
                                                    onClick={(e) => { e.stopPropagation(); setActiveMenuColumn(activeMenuColumn === col.sortKey ? null : col.sortKey as string); }}
                                                    className={`p-1 rounded-full hover:bg-gray-200 dark:hover:bg-gray-600 transition ${isFilterActive ? 'text-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'text-gray-400'}`}
                                                >
                                                    <div className={`w-1.5 h-1.5 rounded-full ${isFilterActive ? 'bg-blue-500' : 'bg-gray-400'}`}></div>
                                                </button>
                                                
                                                {/* Checkbox Menu Dropdown */}
                                                {activeMenuColumn === col.sortKey && (
                                                    <div ref={menuRef} className="absolute top-6 left-0 z-50 w-48 bg-white dark:bg-gray-800 rounded-lg shadow-xl border border-gray-200 dark:border-gray-600 animate-fadeIn p-2">
                                                        <div className="flex items-center justify-between border-b dark:border-gray-700 pb-2 mb-2">
                                                            <span className="text-xs font-bold text-gray-500">فیلتر مقادیر</span>
                                                            <button 
                                                                onClick={() => selectAllCheckbox(col.sortKey as string)}
                                                                className="text-[10px] text-blue-500 hover:underline"
                                                            >
                                                                {(colCheckboxFilters[col.sortKey as string]?.length === activeColumnUniqueValues.length) ? 'لغو انتخاب' : 'انتخاب همه'}
                                                            </button>
                                                        </div>
                                                        <div className="max-h-48 overflow-y-auto space-y-1 custom-scrollbar">
                                                            {activeColumnUniqueValues.map((val, vi) => (
                                                                <label key={`${String(col.sortKey)}-${vi}-${toSafeString(val)}`} className="flex items-center gap-2 px-2 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-700 rounded cursor-pointer text-xs">
                                                                    <input 
                                                                        type="checkbox" 
                                                                        checked={colCheckboxFilters[col.sortKey as string]?.includes(toSafeString(val)) || false}
                                                                        onChange={() => toggleCheckboxFilter(col.sortKey as string, toSafeString(val))}
                                                                        className="rounded text-primary focus:ring-primary w-3.5 h-3.5"
                                                                    />
                                                                    <span className="truncate" title={toSafeString(val)}>{toSafeString(val)}</span>
                                                                </label>
                                                            ))}
                                                            {activeColumnUniqueValues.length === 0 && (
                                                                <div className="text-center text-gray-400 text-xs py-2">موردی یافت نشد</div>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    <div
                                        className="absolute top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-primary/40 active:bg-primary/60 transition-colors z-10"
                                        style={document.documentElement.dir === 'rtl' ? { left: 0, right: 'auto' } : { right: 0, left: 'auto' }}
                                        title="کشیدن برای تغییر عرض ستون"
                                        onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); setResizeState({ key: colKey, colIndex: idx + 1, startX: e.clientX, startW: w }); }}
                                    />
                                        </th>
                                          );
                                      })}
                                      {customRowActions && (
                                        <th className="px-3 pt-3 pb-0.5 w-24 text-center border-l border-gray-200 dark:border-gray-600">اکشن</th>
                                      )}
                                      </tr>
                      {/* Header Row 2: Column Search Inputs */}
                      <tr className="bg-gray-50/50 dark:bg-gray-800/50">
                          {displayColumnsWithKeys.map(({ col, key: colKey }, idx) => (
                              <th key={`search-${colKey}`} className={`pt-0.5 pb-2 px-2 ${dataColBorderClass(idx)} last:border-l-0`}>
                                  {col.sortKey && (
                                      <div className="relative">
                                          <input 
                                              type="text" 
                                              className="w-full text-xs p-1.5 pr-7 border border-gray-200 dark:border-gray-600 rounded bg-white dark:bg-gray-700 outline-none focus:border-primary"
                                              value={(isServer ? server!.colSearch[col.sortKey as string] : colSearch[col.sortKey as string]) || ''}
                                              onChange={(e) => isServer ? server!.onColSearchChange(col.sortKey as string, e.target.value) : setColSearch(prev => ({ ...prev, [col.sortKey as string]: e.target.value }))}
                                          />
                                          <Search className="w-3 h-3 text-gray-400 absolute right-2 top-2" />
                                          {(isServer ? server!.colSearch[col.sortKey as string] : colSearch[col.sortKey as string]) && (
                                              <button 
                                                onClick={() => isServer ? server!.onColSearchChange(col.sortKey as string, '') : setColSearch(prev => ({ ...prev, [col.sortKey as string]: '' }))}
                                                className="absolute left-1 top-1.5 text-gray-400 hover:text-red-500"
                                              >
                                                  <X className="w-3 h-3" />
                                              </button>
                                          )}
                                      </div>
                                  )}
                              </th>
                          ))}
                          {customRowActions && <th className="pt-0.5 pb-2 px-2 border-l border-gray-200 dark:border-gray-600" />}
                      </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-gray-600">
                      {loadingState ? (
                          // 🔧 Skeleton loader — بهبود UX
                          Array.from({ length: 5 }).map((_, i) => (
                              <tr key={`skeleton-${i}`} className="animate-pulse">
                                  {Array.from({ length: colSpan }).map((__, j) => (
                                      <td key={j} className="p-3">
                                          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded"></div>
                                      </td>
                                  ))}
                              </tr>
                          ))
                      ) : paginatedData.length > 0 ? (
                          paginatedData.map((item, idx) => (
                              <tr 
                                key={item.id || idx} 
                                onClick={() => handleSelectOne(item.id)}
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectOne(item.id);
                                  if (onEdit) void onEdit(item);
                                  else if (onViewDetails) void onViewDetails(item);
                                }}
                                className={`
                                    cursor-pointer transition-colors duration-150
                                    ${selectedIds.includes(item.id) 
                                        ? 'bg-blue-50/80 dark:bg-blue-900/30' 
                                        : (idx % 2 === 0 ? 'bg-white dark:bg-gray-800' : 'bg-gray-50 dark:bg-gray-900/40')
                                    }
                                    hover:bg-blue-50/50 dark:hover:bg-blue-900/20
                                `}
                              >
                                  <td className={selectColClass}>
                                      <div className="flex items-center justify-center py-2.5 px-2 w-full h-full">
                                        <button
                                          type="button"
                                          onClick={(e) => { e.stopPropagation(); handleSelectOne(item.id); }}
                                          className={`inline-flex shrink-0 items-center justify-center p-0.5 rounded-full ${selectedIds.includes(item.id) ? 'text-green-600 bg-green-50 dark:bg-green-900/20' : 'text-gray-400 hover:text-green-600'}`}
                                          aria-pressed={selectedIds.includes(item.id)}
                                          title={selectedIds.includes(item.id) ? 'لغو انتخاب' : 'انتخاب'}
                                        >
                                          {selectedIds.includes(item.id) ? (
                                            <CheckCircle className="w-5 h-5" />
                                          ) : (
                                            <Circle className="w-5 h-5" />
                                          )}
                                        </button>
                                      </div>
                                  </td>
                                  {displayColumnsWithKeys.map(({ col, key: colKey }, cIdx) => {
                                      const val = col.accessor(item);
                                      const titleStr = (val != null && typeof val !== 'object') ? String(val) : undefined;
                                      return (
                                      <td key={colKey} className={`p-4 ${dataColBorderClass(cIdx)} overflow-hidden max-w-0`}>
                                          <div className="truncate" title={titleStr}>
                                              {val}
                                          </div>
                                      </td>
                                  );})}
                                  {customRowActions && (
                                    <td className="p-2 border-l border-gray-200 dark:border-gray-600 text-center last:border-l-0" onClick={e => e.stopPropagation()}>
                                      {customRowActions(item)}
                                    </td>
                                  )}
                              </tr>
                          ))
                      ) : (
                          <tr>
                              <td colSpan={colSpan} className="p-16 text-center">
                                  <div className="flex flex-col items-center gap-3">
                                      <div className="w-16 h-16 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
                                          <RefreshCw className="w-8 h-8 text-gray-300 dark:text-gray-500" />
                                      </div>
                                      <p className="text-gray-400 dark:text-gray-500 font-medium">موردی یافت نشد</p>
                                      <p className="text-xs text-gray-300 dark:text-gray-600">با فیلترهای فعلی داده‌ای موجود نیست</p>
                                  </div>
                              </td>
                          </tr>
                      )}
                  </tbody>
              </table>
          </div>

          {/* Footer */}
          <div className="bg-gray-50 dark:bg-gray-900 border-t dark:border-gray-700 p-4 flex flex-col md:flex-row justify-between items-center gap-4">
              <div className="flex items-center gap-2 text-sm text-gray-500">
                  <span>نمایش</span>
                  <select 
                    value={effPageSize}
                    onChange={(e) => changePageSize(Number(e.target.value))}
                    className="bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded p-1 outline-none"
                  >
                      <option value={10}>10</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                      <option value={200}>200</option>
                  </select>
                  <span>ردیف در هر صفحه</span>
                  <span className="mr-2 px-2 border-r border-gray-300 dark:border-gray-600 font-bold">
                      مجموع: {totalRecords} رکورد
                  </span>
              </div>
              
              <div className="flex items-center gap-1">
                  <button 
                    disabled={safePage === 1} 
                    onClick={() => goToPage(1)} 
                    className="p-2 border rounded-lg hover:bg-white dark:hover:bg-gray-700 disabled:opacity-30 transition bg-white dark:bg-gray-800 dark:border-gray-600"
                    title="اولین صفحه"
                  >
                      <ChevronsRight className="w-4 h-4 rtl:rotate-180"/>
                  </button>
                  <button 
                    disabled={safePage === 1} 
                    onClick={() => goToPage(safePage - 1)} 
                    className="p-2 border rounded-lg hover:bg-white dark:hover:bg-gray-700 disabled:opacity-30 transition bg-white dark:bg-gray-800 dark:border-gray-600"
                    title="صفحه قبل"
                  >
                      <ChevronRight className="w-4 h-4 rtl:rotate-180"/>
                  </button>
                  
                  <div className="flex items-center gap-2 px-2">
                      <span className="text-sm font-medium">صفحه</span>
                      <input 
                        type="number" 
                        min={1} 
                        max={totalPages} 
                        value={safePage} 
                        onChange={handlePageInput}
                        className="w-12 text-center p-1 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-sm font-bold outline-none focus:ring-2 focus:ring-primary"
                      />
                      <span className="text-sm font-medium text-gray-500">از {totalPages}</span>
                  </div>

                  <button 
                    disabled={safePage >= totalPages} 
                    onClick={() => goToPage(safePage + 1)} 
                    className="p-2 border rounded-lg hover:bg-white dark:hover:bg-gray-700 disabled:opacity-30 transition bg-white dark:bg-gray-800 dark:border-gray-600"
                    title="صفحه بعد"
                  >
                      <ChevronLeft className="w-4 h-4 rtl:rotate-180"/>
                  </button>
                  <button 
                    disabled={safePage >= totalPages} 
                    onClick={() => goToPage(totalPages)} 
                    className="p-2 border rounded-lg hover:bg-white dark:hover:bg-gray-700 disabled:opacity-30 transition bg-white dark:bg-gray-800 dark:border-gray-600"
                    title="آخرین صفحه"
                  >
                      <ChevronsLeft className="w-4 h-4 rtl:rotate-180"/>
                  </button>
              </div>
          </div>
      </div>
    </div>
  );
}
