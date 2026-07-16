import React from 'react';
import { Search, X, Loader2 } from 'lucide-react';
import { api } from '../apiClient';
import { LookupConfig } from '../services/reportDefinitions';

interface Props {
  config?: LookupConfig;
  value: any;
  onChange: (value: any) => void;
  readOnly?: boolean;
  placeholder?: string;
  className?: string;
}

interface Row {
  value: string;
  label: string;
}

/**
 * فیلد «رابطه/جستجو» پویا: نتایج زنده از یک جدول دیگر را با جستجو می‌آورد و مقدار انتخابی را ذخیره می‌کند.
 * برخلاف select با گزینه‌های ثابت، داده همیشه به‌روز است (snapshot نمی‌شود).
 */
export const LookupField: React.FC<Props> = ({ config, value, onChange, readOnly = false, placeholder, className }) => {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [rows, setRows] = React.useState<Row[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [selectedLabel, setSelectedLabel] = React.useState<string>('');
  const boxRef = React.useRef<HTMLDivElement>(null);

  const table = config?.table || '';
  const valueField = config?.valueField || 'id';
  const labelField = config?.labelField || 'name';
  const searchFields = config?.searchFields?.length ? config!.searchFields! : [labelField, valueField];
  const limit = config?.limit && config.limit > 0 ? config.limit : 20;

  const baseClass =
    className ||
    'w-full p-2.5 border rounded-xl bg-white dark:bg-gray-700 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition flex items-center justify-between gap-2 text-right';

  // برچسب مقدار فعلی را از دیتابیس می‌گیریم (وقتی فقط مقدار ذخیره‌شده داریم)
  React.useEffect(() => {
    let alive = true;
    const resolveLabel = async () => {
      if (!table || value === undefined || value === null || value === '') {
        setSelectedLabel('');
        return;
      }
      try {
        const { data } = await api
          .from(table)
          .select(`${valueField},${labelField}`)
          .eq(valueField, value)
          .limit(1);
        const row = (data || [])[0];
        if (alive) setSelectedLabel(row ? String(row[labelField] ?? value) : String(value));
      } catch {
        if (alive) setSelectedLabel(String(value));
      }
    };
    resolveLabel();
    return () => { alive = false; };
  }, [table, valueField, labelField, value]);

  const runSearch = React.useCallback(async (q: string) => {
    if (!table) return;
    setLoading(true);
    try {
      let req = api.from(table).select(`${valueField},${labelField}`).limit(limit);
      for (const f of config?.filters || []) {
        if (f.column) req = req.eq(f.column, f.value);
      }
      const term = q.trim();
      if (term) {
        const orExpr = searchFields.map(col => `${col}.ilike.*${term}*`).join(',');
        req = req.or(orExpr);
      }
      if (config?.orderBy) req = req.order(config.orderBy, { ascending: true });
      const { data, error } = await req;
      if (error) throw error;
      const mapped: Row[] = (data || [])
        .filter((r: any) => r[valueField] != null)
        .map((r: any) => ({ value: String(r[valueField] ?? ''), label: String(r[labelField] ?? r[valueField] ?? '') }));
      setRows(mapped);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [table, valueField, labelField, limit, searchFields, config?.filters, config?.orderBy]);

  // باز شدن لیست → بارگذاری اولیه؛ تغییر متن جستجو → جستجوی debounce
  React.useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => runSearch(query), 250);
    return () => clearTimeout(t);
  }, [open, query, runSearch]);

  // بستن با کلیک بیرون
  React.useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const hasValue = value !== undefined && value !== null && value !== '';

  if (!table) {
    return <div className="text-[11px] text-amber-600 p-2 border border-dashed rounded-xl">جدول مرجع برای این فیلد تنظیم نشده است.</div>;
  }

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        className={baseClass}
        disabled={readOnly}
        onClick={() => { if (!readOnly) { setOpen(o => !o); setQuery(''); } }}
      >
        <span className={hasValue ? '' : 'text-gray-400'}>
          {hasValue ? (selectedLabel || String(value)) : (placeholder || 'انتخاب / جستجو...')}
        </span>
        {hasValue && !readOnly ? (
          <X
            className="w-4 h-4 text-gray-400 hover:text-red-500 shrink-0"
            onClick={e => { e.stopPropagation(); onChange(''); setSelectedLabel(''); }}
          />
        ) : (
          <Search className="w-4 h-4 text-gray-400 shrink-0" />
        )}
      </button>

      {open && !readOnly && (
        <div className="absolute z-30 mt-1 w-full bg-white dark:bg-gray-800 border rounded-xl shadow-lg overflow-hidden">
          <div className="p-2 border-b dark:border-gray-700 relative">
            <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              autoFocus
              type="text"
              className="w-full pr-9 pl-2 py-2 text-sm border rounded-lg bg-gray-50 dark:bg-gray-700 outline-none"
              placeholder="جستجو..."
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </div>
          <div className="max-h-56 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-4 text-xs text-gray-400">
                <Loader2 className="w-4 h-4 animate-spin" /> در حال جستجو...
              </div>
            ) : rows.length === 0 ? (
              <div className="py-4 text-center text-xs text-gray-400">موردی یافت نشد</div>
            ) : (
              rows.map(r => (
                <button
                  key={r.value}
                  type="button"
                  className={`w-full text-right px-3 py-2 text-sm hover:bg-primary/5 ${String(value) === r.value ? 'bg-primary/10 font-bold' : ''}`}
                  onClick={() => { onChange(r.value); setSelectedLabel(r.label); setOpen(false); }}
                >
                  {r.label}
                  <span className="text-[10px] text-gray-400 mr-2">{r.value}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LookupField;
