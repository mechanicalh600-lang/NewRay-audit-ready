import { api } from '../apiClient';
import { SELECT_OPTIONS_TABLE_CONFIG } from '../pages/reports/reportFormDesign.constants';
import type { ReportFieldSchema, ReportFormSchema } from '../services/reportDefinitions';

export type SelectOption = { label: string; value: string };

/** جداولی که ستون sort_order دارند */
const SORTABLE_TABLES = new Set(['shifts', 'shift_types']);

/** نگاشت کلید فیلد → جدول منبع گزینه‌ها (برای فرم‌های قدیمی بدون optionsTable) */
export const FIELD_KEY_TO_OPTIONS_TABLE: Record<string, string> = {
  shift_name: 'shifts',
  shift_type: 'shift_types',
  shift: 'shifts',
};

export function resolveOptionsTable(field: Pick<ReportFieldSchema, 'key' | 'optionsTable'>): string | undefined {
  if (field.optionsTable) return field.optionsTable;
  return FIELD_KEY_TO_OPTIONS_TABLE[field.key];
}

export function fieldNeedsDynamicOptions(field: Pick<ReportFieldSchema, 'type' | 'key' | 'optionsTable'>): boolean {
  if (field.type !== 'select' && field.type !== 'multi_select' && field.type !== 'radio') return false;
  return !!resolveOptionsTable(field);
}

function mapRowsToOptions(
  rows: Record<string, unknown>[],
  labelCol: string,
  valueCol: string,
): SelectOption[] {
  return rows
    .filter(r => r[labelCol] != null)
    .map(r => ({
      label: String(r[labelCol] ?? ''),
      value: String(r[valueCol] ?? r[labelCol] ?? ''),
    }));
}

export async function fetchSelectOptionsFromTable(table: string): Promise<SelectOption[]> {
  const cfg = SELECT_OPTIONS_TABLE_CONFIG[table];
  const labelCol = cfg?.labelCol ?? 'name';
  const valueCol = cfg?.valueCol ?? 'code';

  // 🔒 امنیت: هرگز `select('*')` نزنیم — مخصوصاً روی app_users که password_hash دارد.
  // فقط ستون‌های لازم (label, value, و در صورت نیاز sort_order) انتخاب می‌شوند.
  const selectCols = SORTABLE_TABLES.has(table)
    ? `${labelCol},${valueCol},sort_order`
    : `${labelCol},${valueCol}`;

  const runQuery = async (withSort: boolean) => {
    let q = api.from(table).select(selectCols);
    if (withSort && SORTABLE_TABLES.has(table)) {
      q = q.order('sort_order', { ascending: true });
    }
    return q;
  };

  try {
    const { data, error } = await runQuery(true);
    if (!error && Array.isArray(data)) {
      return mapRowsToOptions(data as Record<string, unknown>[], labelCol, valueCol);
    }
    if (error && SORTABLE_TABLES.has(table)) {
      const retry = await runQuery(false);
      if (!retry.error && Array.isArray(retry.data)) {
        return mapRowsToOptions(retry.data as Record<string, unknown>[], labelCol, valueCol);
      }
    }
    if (error) console.warn('fetchSelectOptionsFromTable:', table, error.message);
  } catch (e) {
    console.warn('fetchSelectOptionsFromTable:', table, e);
  }
  return [];
}

/** حذف گزینه‌های ثابت snapshot شده — runtime از DB بارگذاری می‌کند */
export function normalizeSelectFieldForDynamicOptions(field: ReportFieldSchema): ReportFieldSchema {
  const table = resolveOptionsTable(field);
  if (!table || !fieldNeedsDynamicOptions(field)) return field;
  const { options: _removed, ...rest } = field;
  return { ...rest, optionsTable: field.optionsTable ?? table };
}

export function normalizeReportFormSchema(formSchema: ReportFormSchema | undefined): ReportFormSchema {
  if (!formSchema?.fields?.length) return formSchema ?? { tabs: [], fields: [], groups: [], sections: [] };
  return {
    ...formSchema,
    fields: formSchema.fields.map(normalizeSelectFieldForDynamicOptions),
  };
}
