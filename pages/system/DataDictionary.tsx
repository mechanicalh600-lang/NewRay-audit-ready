import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../apiClient';
import { getMappingsForTable, updateFieldLabel, FieldColumnMapping } from '../../services/fieldColumnMapper';
import { showError, showSaveSuccess, showInfo } from '../../utils/feedback';
import { Database, Save, RefreshCw, Search, BookOpen, Table2, AlertCircle } from 'lucide-react';

/**
 * صفحه دیکشنری — مدیریت نام نمایشی فیلدها
 *
 * ادمین می‌تواند برای هر جدول:
 * ۱. لیست ستون‌های موجود را ببیند
 * ۲. برای هر ستون، label فارسی تعریف کند
 * ۳. نگاشت فیلدهای سفارشی (ext_*) را ببیند
 *
 * این نام‌ها در فرم‌ساز و گزارش‌ها نمایش داده می‌شوند.
 */

const ENTITY_TABLES = [
  { name: 'work_orders', label: 'دستور کارها' },
  { name: 'equipment', label: 'تجهیزات' },
  { name: 'parts', label: 'قطعات' },
  { name: 'pm_plans', label: 'برنامه‌های نگهداری پیشگیرانه' },
  { name: 'personnel', label: 'پرسنل' },
  { name: 'projects', label: 'پروژه‌ها' },
  { name: 'part_requests', label: 'درخواست کالا' },
  { name: 'purchase_requests', label: 'درخواست خرید' },
  { name: 'technical_documents', label: 'اسناد فنی' },
  { name: 'technical_suggestions', label: 'پیشنهادات فنی' },
  { name: 'meeting_minutes', label: 'صورتجلسات' },
  { name: 'factory_goods_exits', label: 'خروج کالا' },
  { name: 'service_repair_requests', label: 'خدمات/تعمیرات' },
  { name: 'personnel_missions', label: 'مأموریت‌ها' },
  { name: 'personnel_skills', label: 'مهارت‌های پرسنل' },
  { name: 'performance_evaluations', label: 'ارزیابی عملکرد' },
  { name: 'training_courses', label: 'دوره‌های آموزشی' },
  { name: 'work_permits', label: 'مجوز کار' },
  { name: 'inspections', label: 'بازرسی‌ها' },
  { name: 'maintenance_plans', label: 'برنامه‌های نگهداری' },
];

interface ColumnInfo {
  column_name: string;
  data_type: string;
  is_nullable: string;
  column_default: string | null;
}

interface FieldMapping extends FieldColumnMapping {
  customLabel?: string;
  isEditing?: boolean;
}

const DataDictionaryPage: React.FC = () => {
  const [selectedTable, setSelectedTable] = useState<string>('work_orders');
  const [columns, setColumns] = useState<ColumnInfo[]>([]);
  const [mappings, setMappings] = useState<Map<string, FieldMapping>>(new Map());
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [savingKey, setSavingKey] = useState<string | null>(null);

  // بارگذاری ستون‌های جدول و نگاشت‌ها
  const loadData = useCallback(async (tableName: string) => {
    setLoading(true);
    try {
      // ۱. دریافت ستون‌های جدول از list_table_columns RPC (به‌جای exec_read_only_query)
      const { data: cols, error: colsErr } = await api.rpc('list_table_columns', {
        qualified_tname: tableName,
      });
      if (colsErr) throw colsErr;
      // list_table_columns فقط column_name, data_type, is_nullable برمی‌گرداند
      // column_default را اضافه می‌کنیم
      const enrichedCols: ColumnInfo[] = (cols || []).map((c: any) => ({
        column_name: c.column_name,
        data_type: c.data_type,
        is_nullable: c.is_nullable,
        column_default: null,
      }));
      setColumns(enrichedCols);

      // ۲. دریافت نگاشت‌ها
      const maps = await getMappingsForTable(tableName);
      const map = new Map<string, FieldMapping>();
      for (const m of maps) {
        map.set(m.field_key, { ...m, customLabel: m.field_label || '' });
      }
      setMappings(map);
    } catch (e) {
      showError('خطا در بارگذاری داده‌ها: ' + (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(selectedTable);
  }, [selectedTable, loadData]);

  // دریافت label برای یک ستون
  const getLabelForColumn = (columnName: string): string => {
    // اگر نگاشت وجود دارد
    for (const [, m] of mappings) {
      if (m.column_name === columnName && m.field_label) {
        return m.field_label;
      }
    }
    return '';
  };

  // دریافت field_key برای یک ستون ext_*
  const getFieldKeyForColumn = (columnName: string): string => {
    for (const [, m] of mappings) {
      if (m.column_name === columnName) {
        return m.field_key;
      }
    }
    return '';
  };

  // به‌روزرسانی label
  const handleLabelChange = (columnName: string, label: string) => {
    const fieldKey = getFieldKeyForColumn(columnName) || columnName;
    setMappings(prev => {
      const newMap = new Map(prev);
      const existing = newMap.get(fieldKey);
      if (existing) {
        newMap.set(fieldKey, { ...existing, field_label: label, customLabel: label });
      } else {
        newMap.set(fieldKey, {
          entity_table: selectedTable,
          field_key: fieldKey,
          column_name: columnName,
          field_label: label,
          customLabel: label,
        });
      }
      return newMap;
    });
  };

  // ذخیره label
  const handleSave = async (columnName: string) => {
    const fieldKey = getFieldKeyForColumn(columnName) || columnName;
    const mapping = mappings.get(fieldKey);
    if (!mapping) return;

    setSavingKey(columnName);
    try {
      const ok = await updateFieldLabel(selectedTable, fieldKey, mapping.customLabel || '');
      if (ok) {
        showSaveSuccess();
      } else {
        // اگر نگاشت وجود نداشت، بساز
        const { error } = await api.from('field_column_mappings').insert([{
          entity_table: selectedTable,
          field_key: fieldKey,
          column_name: columnName,
          field_label: mapping.customLabel || null,
          field_type: 'text',
        }]);
        if (error) throw error;
        showSaveSuccess();
        await loadData(selectedTable); // refresh
      }
    } catch (e) {
      showError('خطا در ذخیره: ' + (e as Error).message);
    } finally {
      setSavingKey(null);
    }
  };

  // فیلتر ستون‌ها بر اساس search
  const filteredColumns = columns.filter(col => {
    if (!search) return true;
    const s = search.toLowerCase();
    const label = getLabelForColumn(col.column_name).toLowerCase();
    return col.column_name.toLowerCase().includes(s) || label.includes(s);
  });

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
          <BookOpen className="w-7 h-7 text-primary" />
          دیکشنری داده
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
          نام نمایشی فیلدها را برای کاربران تعریف کنید. این نام‌ها در فرم‌ها و گزارش‌ها نمایش داده می‌شوند.
        </p>
      </div>

      {/* انتخاب جدول */}
      <div className="mb-4 flex flex-wrap gap-2 items-center">
        <Table2 className="w-5 h-5 text-gray-500" />
        <select
          value={selectedTable}
          onChange={(e) => setSelectedTable(e.target.value)}
          className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-sm font-medium"
        >
          {ENTITY_TABLES.map(t => (
            <option key={t.name} value={t.name}>{t.label} ({t.name})</option>
          ))}
        </select>

        <div className="relative flex-1 max-w-xs mr-auto">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="جستجوی فیلد..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pr-10 pl-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-sm"
          />
        </div>

        <button
          onClick={() => loadData(selectedTable)}
          className="px-3 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg text-sm font-medium flex items-center gap-1"
        >
          <RefreshCw className="w-4 h-4" />
          بارگذاری مجدد
        </button>
      </div>

      {/* راهنما */}
      <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg text-sm text-blue-800 dark:text-blue-200 flex items-start gap-2">
        <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-medium mb-1">راهنما:</p>
          <ul className="list-disc list-inside space-y-0.5 text-xs">
            <li>نام ستون (مثلاً <code>ext_text_01</code>) نام واقعی در دیتابیس است و تغییر نمی‌کند.</li>
            <li>نام نمایشی (مثلاً «کد پروژه») نامی است که کاربران در فرم‌ها و گزارش‌ها می‌بینند.</li>
            <li>ستون‌های <code>ext_*</code> ستون‌های رزرو هستند که ادمین می‌تواند برای فیلدهای سفارشی استفاده کند.</li>
            <li>وقتی در فرم‌ساز فیلدی با کلید دلخواه می‌سازید، سیستم خودکار آن را به یک ستون <code>ext_*</code> خالی نگاشت می‌کند.</li>
          </ul>
        </div>
      </div>

      {/* جدول ستون‌ها */}
      {loading ? (
        <div className="text-center py-8 text-gray-500">در حال بارگذاری...</div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-700">
                <tr>
                  <th className="px-4 py-3 text-right font-medium text-gray-600 dark:text-gray-300">نام ستون (DB)</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-600 dark:text-gray-300">نوع داده</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-600 dark:text-gray-300">نام نمایشی (فارسی)</th>
                  <th className="px-4 py-3 text-right font-medium text-gray-600 dark:text-gray-300">field_key نگاشت‌شده</th>
                  <th className="px-4 py-3 text-center font-medium text-gray-600 dark:text-gray-300">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {filteredColumns.map(col => {
                  const label = getLabelForColumn(col.column_name);
                  const fieldKey = getFieldKeyForColumn(col.column_name);
                  const isExt = col.column_name.startsWith('ext_');
                  const isCustom = col.column_name === 'custom_fields';
                  return (
                    <tr key={col.column_name} className={`hover:bg-gray-50 dark:hover:bg-gray-700/30 ${isExt ? 'bg-yellow-50/30 dark:bg-yellow-900/10' : ''}`}>
                      <td className="px-4 py-2 font-mono text-xs">
                        {col.column_name}
                        {isExt && <span className="mr-2 text-xs text-yellow-600 dark:text-yellow-400">(رزرو)</span>}
                        {isCustom && <span className="mr-2 text-xs text-purple-600 dark:text-purple-400">(JSON)</span>}
                      </td>
                      <td className="px-4 py-2 text-xs text-gray-500">{col.data_type}</td>
                      <td className="px-4 py-2">
                        <input
                          type="text"
                          value={label}
                          onChange={(e) => handleLabelChange(col.column_name, e.target.value)}
                          placeholder="—"
                          className="w-full px-2 py-1 border border-gray-200 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800"
                        />
                      </td>
                      <td className="px-4 py-2 font-mono text-xs text-gray-400">
                        {fieldKey || '—'}
                      </td>
                      <td className="px-4 py-2 text-center">
                        <button
                          onClick={() => handleSave(col.column_name)}
                          disabled={savingKey === col.column_name}
                          className="px-2 py-1 bg-primary text-white rounded text-xs hover:bg-primary-dark disabled:opacity-50 flex items-center gap-1 mx-auto"
                        >
                          <Save className="w-3 h-3" />
                          {savingKey === col.column_name ? 'در حال ذخیره...' : 'ذخیره'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filteredColumns.length === 0 && (
            <div className="text-center py-8 text-gray-500">
              {search ? 'هیچ فیلدی یافت نشد.' : 'جدول انتخاب‌شده ستونی ندارد.'}
            </div>
          )}
        </div>
      )}

      {/* خلاصه */}
      <div className="mt-4 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-lg text-xs text-gray-600 dark:text-gray-400 flex items-center gap-4">
        <Database className="w-4 h-4" />
        <span>کل ستون‌ها: {columns.length}</span>
        <span>ستون‌های رزرو (ext_*): {columns.filter(c => c.column_name.startsWith('ext_')).length}</span>
        <span>نگاشت‌شده: {mappings.size}</span>
      </div>
    </div>
  );
};

export default DataDictionaryPage;
