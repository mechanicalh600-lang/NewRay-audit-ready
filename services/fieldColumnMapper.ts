/**
 * Field Column Mapper — نگاشت فیلدهای سفارشی به ستون‌های رزرو (ext_*)
 *
 * مشکل: ادمین در فرم‌ساز فیلدی با key دلخواه می‌سازد (مثلاً "customer_name")
 * ولی این ستون در DB وجود ندارد. ستون‌های رزرو (ext_text_01 و...) موجودند.
 *
 * راه‌حل: این ماژول نگاشت بین field.key و column_name را مدیریت می‌کند.
 *
 * الگوی کار:
 * ۱. ادمین فیلد "customer_name" می‌سازد
 * ۲. سیستم اولین ext_text خالی را پیدا می‌کند (مثلاً ext_text_03)
 * ۳. در field_column_mappings ثبت می‌کند: work_orders / customer_name / ext_text_03
 * ۴. هنگام ذخیره، fieldToColumn این نگاشت را می‌خواند
 */

import { api } from '../apiClient';

// ===== Types =====

export interface FieldColumnMapping {
  id?: string;
  entity_table: string;
  field_key: string;
  column_name: string;  // مثلاً ext_text_03
  field_label?: string;
  field_type?: string;
}

// ===== Cache (in-memory) =====

const cache = new Map<string, Map<string, FieldColumnMapping>>();
// key: entity_table → Map<field_key, mapping>

let cacheLoaded = false;

// ===== ستون‌های رزرو موجود =====

export const RESERVED_COLUMNS = {
  text: Array.from({ length: 20 }, (_, i) => `ext_text_${String(i + 1).padStart(2, '0')}`),
  number: Array.from({ length: 10 }, (_, i) => `ext_num_${String(i + 1).padStart(2, '0')}`),
  date: Array.from({ length: 5 }, (_, i) => `ext_date_${String(i + 1).padStart(2, '0')}`),
  boolean: Array.from({ length: 5 }, (_, i) => `ext_bool_${String(i + 1).padStart(2, '0')}`),
};

export type FieldType = 'text' | 'number' | 'date' | 'boolean' | 'json' | 'select' | 'lookup' | 'other';

/**
 * تشخیص نوع ستون رزرو بر اساس نوع فیلد
 */
export function getReservedColumnType(fieldType: string): 'text' | 'number' | 'date' | 'boolean' | 'json' {
  const t = String(fieldType || '').toLowerCase();
  if (['number', 'numeric', 'currency'].includes(t)) return 'number';
  if (['date', 'shamsi_date', 'time'].includes(t)) return 'date';
  if (['checkbox', 'boolean', 'bool'].includes(t)) return 'boolean';
  if (['matrix', 'repeatable_list', 'repeatable_section', 'time_pair', 'attendance', 'container', 'file'].includes(t)) return 'json';
  return 'text'; // text, select, lookup, textarea, radio, و...
}

/**
 * دریافت لیست ستون‌های رزرو برای یک نوع
 */
export function getReservedColumns(type: 'text' | 'number' | 'date' | 'boolean' | 'json'): string[] {
  if (type === 'json') return RESERVED_COLUMNS.text; // JSON در custom_fields ذخیره می‌شود ولی fallback به text
  return RESERVED_COLUMNS[type];
}

// ===== بارگذاری نگاشت‌ها از DB =====

async function loadMappingsFromDb(): Promise<void> {
  if (cacheLoaded) return;
  cacheLoaded = true;
  try {
    const { data, error } = await api.from('field_column_mappings').select('*');
    if (error) return;
    cache.clear();
    for (const row of data || []) {
      const entityTable = String(row.entity_table);
      if (!cache.has(entityTable)) cache.set(entityTable, new Map());
      cache.get(entityTable)!.set(String(row.field_key), {
        id: String(row.id),
        entity_table: entityTable,
        field_key: String(row.field_key),
        column_name: String(row.column_name),
        field_label: row.field_label || undefined,
        field_type: row.field_type || undefined,
      });
    }
  } catch {
    // silent — cache خالی می‌ماند
  }
}

/**
 * پاک کردن cache (برای تست یا refresh)
 */
export function clearFieldMappingCache(): void {
  cache.clear();
  cacheLoaded = false;
}

// ===== ستون‌های پیش‌فرض (همیشه موجود) =====

const BUILTIN_COLUMNS = new Set([
  'id', 'tracking_code', 'title', 'description', 'status', 'priority',
  'created_at', 'updated_at', 'created_by', 'updated_by',
  'equipment_id', 'equipment_code', 'equipment_name',
  'requester_id', 'requester_name', 'request_date', 'request_time',
  'work_category', 'work_type', 'failure_description', 'source_pm_plan_id',
  'assignee_id', 'assignee_role', 'initiator_id', 'closed_by_id',
  'labor_hours', 'labor_cost', 'parts_cost', 'total_cost',
  'has_failure_report', 'maintenance_count',
  'payload', 'payload_version', 'definition_id', 'report_date',
  'category', 'location', 'tag', 'name', 'code', 'personnel_code',
  'full_name', 'personnel_id', 'role', 'username', 'is_default_password',
  'avatar', 'color_theme', 'snow_mode', 'dark_mode', 'password_hash',
  // ستون‌های workflow
  'workflow_id', 'current_step_id', 'module', 'data', 'entity_id', 'entity_table',
  'assignee_role', 'initiator_id', 'seen_by',
  // ستون‌های گزارش
  'report_date', 'shift', 'operator', 'supervisor',
]);

/**
 * بررسی اینکه آیا field_key یک ستون پیش‌فرض است
 */
export function isBuiltinColumn(fieldKey: string): boolean {
  return BUILTIN_COLUMNS.has(String(fieldKey || '').trim());
}

/**
 * بررسی اینکه آیا field_key یک ext_* است
 */
export function isReservedColumn(fieldKey: string): boolean {
  const k = String(fieldKey || '').trim();
  return /^ext_(text|num|date|bool)_\d{2}$/.test(k);
}

// ===== نگاشت field_key → column_name =====

/**
 * دریافت نام ستون فیزیکی برای یک field_key
 * - اگر field_key یک ستون پیش‌فرض است → همان را برمی‌گرداند
 * - اگر field_key یک ext_* است → همان را برمی‌گرداند
 * - اگر نگاشت در DB وجود دارد → column_name را برمی‌گرداند
 * - در غیر این صورت → field_key را برمی‌گرداند (امیدوارانه در custom_fields ذخیره شود)
 */
export async function resolveColumn(
  entityTable: string,
  fieldKey: string,
  fieldType?: string
): Promise<string> {
  const key = String(fieldKey || '').trim();
  if (!key) return '';

  // ستون پیش‌فرض
  if (isBuiltinColumn(key)) return key;

  // خودش ext_* است
  if (isReservedColumn(key)) return key;

  // بارگذاری cache
  await loadMappingsFromDb();

  // بررسی cache
  const entityMap = cache.get(entityTable);
  if (entityMap && entityMap.has(key)) {
    return entityMap.get(key)!.column_name;
  }

  // نگاشت وجود ندارد — در custom_fields ذخیره می‌شود (یا باید ساخته شود)
  // برای حفظ backward compatibility، field_key را برمی‌گردانیم
  // (اگر جدول custom_fields داشته باشد، در آن ذخیره می‌شود)
  return key;
}

/**
 * تضمین وجود نگاشت برای یک field_key
 * اگر field_key سفارشی است و نگاشت ندارد، یک ext_* خالی اختصاص می‌دهد
 */
export async function ensureMapping(
  entityTable: string,
  fieldKey: string,
  fieldType: string = 'text',
  fieldLabel?: string
): Promise<string> {
  const key = String(fieldKey || '').trim();
  if (!key) return '';
  if (isBuiltinColumn(key)) return key;
  if (isReservedColumn(key)) return key;

  await loadMappingsFromDb();

  // بررسی موجود بودن نگاشت
  if (!cache.has(entityTable)) cache.set(entityTable, new Map());
  const entityMap = cache.get(entityTable)!;
  if (entityMap.has(key)) {
    return entityMap.get(key)!.column_name;
  }

  // نوع ستون رزرو
  const reservedType = getReservedColumnType(fieldType);
  const reservedCols = getReservedColumns(reservedType);

  // پیدا کردن ext_* خالی
  const usedColumns = new Set<string>();
  for (const m of entityMap.values()) {
    usedColumns.add(m.column_name);
  }

  let availableColumn: string | null = null;
  for (const col of reservedCols) {
    if (!usedColumns.has(col)) {
      availableColumn = col;
      break;
    }
  }

  if (!availableColumn) {
    // همه ext_* پر هستند — fallback به custom_fields (JSONB)
    // در این حالت، در custom_fields ذخیره می‌شود
    return `custom_fields->>${key}`;
  }

  // ثبت نگاشت در DB
  try {
    const { data, error } = await api.from('field_column_mappings').insert([{
      entity_table: entityTable,
      field_key: key,
      column_name: availableColumn,
      field_label: fieldLabel || null,
      field_type: fieldType,
    }]).select('*').single();

    if (!error && data) {
      entityMap.set(key, {
        id: String(data.id),
        entity_table: entityTable,
        field_key: key,
        column_name: availableColumn,
        field_label: fieldLabel,
        field_type: fieldType,
      });
      return availableColumn;
    }
  } catch {
    // silent
  }

  // fallback: field_key را برمی‌گردانیم (شاید در custom_fields ذخیره شود)
  return key;
}

/**
 * دریافت همه نگاشت‌ها برای یک جدول
 */
export async function getMappingsForTable(entityTable: string): Promise<FieldColumnMapping[]> {
  await loadMappingsFromDb();
  const entityMap = cache.get(entityTable);
  if (!entityMap) return [];
  return Array.from(entityMap.values());
}

/**
 * دریافت label نمایشی برای یک field_key (برای دیکشنری)
 */
export async function getFieldLabel(
  entityTable: string,
  fieldKey: string
): Promise<string | null> {
  await loadMappingsFromDb();
  const entityMap = cache.get(entityTable);
  if (!entityMap) return null;
  const mapping = entityMap.get(fieldKey);
  return mapping?.field_label || null;
}

/**
 * به‌روزرسانی label یک field_key (برای دیکشنری)
 */
export async function updateFieldLabel(
  entityTable: string,
  fieldKey: string,
  label: string
): Promise<boolean> {
  await loadMappingsFromDb();
  if (!cache.has(entityTable)) cache.set(entityTable, new Map());
  const entityMap = cache.get(entityTable)!;

  const existing = entityMap.get(fieldKey);
  if (existing) {
    try {
      const { error } = await api
        .from('field_column_mappings')
        .update({ field_label: label, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
      if (!error) {
        existing.field_label = label;
        return true;
      }
    } catch {
      // silent
    }
  }
  return false;
}

/**
 * حذف نگاشت (وقتی فیلد از فرم حذف می‌شود)
 */
export async function deleteMapping(
  entityTable: string,
  fieldKey: string
): Promise<boolean> {
  await loadMappingsFromDb();
  const entityMap = cache.get(entityTable);
  if (!entityMap) return false;
  const existing = entityMap.get(fieldKey);
  if (!existing || !existing.id) return false;

  try {
    const { error } = await api
      .from('field_column_mappings')
      .delete()
      .eq('id', existing.id);
    if (!error) {
      entityMap.delete(fieldKey);
      return true;
    }
  } catch {
    // silent
  }
  return false;
}
