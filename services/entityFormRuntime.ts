import { api } from '../apiClient';
import { User } from '../types';
import { ReportFieldSchema } from './reportDefinitions';
import { ProcessFormDefinition } from './processFormDefinitions';
import { getEntityFormConfig } from '../config/entityFormModules';
import { fetchNextTrackingCode } from '../workflowStore';
import { startEntityWorkflow } from './entityWorkflow';
import { validateDynamicForm } from '../utils/validateDynamicForm';
import { resolveColumn, ensureMapping, isBuiltinColumn } from './fieldColumnMapper';

const JSON_FIELD_TYPES = new Set(['matrix', 'repeatable_list', 'time_pair', 'attendance', 'repeatable_section', 'file', 'container']);

/**
 * نگاشت field.key → column_name (sync version برای backward compat)
 * برای فیلدهای پیش‌فرض، همان key را برمی‌گرداند.
 * برای فیلدهای سفارشی، باید از formValuesToDbRowAsync استفاده شود.
 */
export function fieldToColumn(field: ReportFieldSchema): string {
  const key = (field.key || '').trim();
  if (isBuiltinColumn(key)) return key;
  // برای فیلدهای سفارشی در حالت sync، key را برمی‌گردانیم
  // (در حالت async، ensureMapping آن را به ext_* نگاشت می‌کند)
  return key;
}

/**
 * نسخه async از fieldToColumn که برای فیلدهای سفارشی از ext_* استفاده می‌کند.
 */
export async function fieldToColumnAsync(
  field: ReportFieldSchema,
  entityTable: string
): Promise<string> {
  const key = (field.key || '').trim();
  if (isBuiltinColumn(key)) return key;
  return ensureMapping(entityTable, key, field.type || 'text', field.label);
}

/**
 * تبدیل مقادیر فرم به ردیف DB (async — برای پشتیبانی از فیلدهای سفارشی)
 */
export async function formValuesToDbRowAsync(
  formValue: Record<string, unknown>,
  fields: ReportFieldSchema[],
  entityTable: string
): Promise<Record<string, unknown>> {
  const row: Record<string, unknown> = {};
  const customFields: Record<string, unknown> = {};

  for (const field of fields) {
    const key = (field.key || '').trim();
    if (!key) continue;
    let val = formValue[field.key];
    if (val === undefined) continue;

    // دریافت نام ستون (پیش‌فرض یا ext_*)
    const col = await fieldToColumnAsync(field, entityTable);

    // اگر col شامل custom_fields است (مثلاً custom_fields->>field_key)
    if (col.startsWith('custom_fields')) {
      customFields[key] = val;
      continue;
    }

    if (field.type === 'number') {
      row[col] = val === '' || val == null ? null : Number(val);
      continue;
    }
    if (field.type === 'checkbox') {
      row[col] = !!val;
      continue;
    }
    if (JSON_FIELD_TYPES.has(field.type)) {
      row[col] = val ?? (field.type === 'repeatable_list' ? [] : {});
      continue;
    }
    row[col] = val;
  }

  // اگر customFields دارد، در custom_fields ذخیره کن
  if (Object.keys(customFields).length > 0) {
    row['custom_fields'] = customFields;
  }

  return row;
}

export function formValuesToDbRow(
  formValue: Record<string, unknown>,
  fields: ReportFieldSchema[]
): Record<string, unknown> {
  // نسخه sync (backward compat) — فقط برای فیلدهای پیش‌فرض کار می‌کند
  const row: Record<string, unknown> = {};
  for (const field of fields) {
    const col = fieldToColumn(field);
    if (!col) continue;
    let val = formValue[field.key];
    if (val === undefined) continue;
    if (field.type === 'number') {
      row[col] = val === '' || val == null ? null : Number(val);
      continue;
    }
    if (field.type === 'checkbox') {
      row[col] = !!val;
      continue;
    }
    if (JSON_FIELD_TYPES.has(field.type)) {
      row[col] = val ?? (field.type === 'repeatable_list' ? [] : {});
      continue;
    }
    row[col] = val;
  }
  return row;
}

/**
 * تبدیل ردیف DB به مقادیر فرم (async — برای پشتیبانی از فیلدهای سفارشی)
 */
export async function dbRowToFormValuesAsync(
  row: Record<string, unknown>,
  fields: ReportFieldSchema[],
  entityTable: string
): Promise<Record<string, unknown>> {
  const formValue: Record<string, unknown> = {};
  const customFieldsData = (row['custom_fields'] as Record<string, unknown>) || {};

  for (const field of fields) {
    const key = (field.key || '').trim();
    if (!key) continue;
    const col = await fieldToColumnAsync(field, entityTable);

    let raw: unknown;
    if (col.startsWith('custom_fields')) {
      raw = customFieldsData[key];
    } else {
      raw = row[col];
    }

    if (raw === undefined || raw === null) {
      if (field.defaultValue !== undefined) formValue[field.key] = field.defaultValue;
      else if (field.type === 'repeatable_list') formValue[field.key] = [];
      else if (JSON_FIELD_TYPES.has(field.type)) formValue[field.key] = field.type === 'matrix' ? {} : [];
      else formValue[field.key] = '';
    } else {
      formValue[field.key] = raw;
    }
  }
  return formValue;
}

export function dbRowToFormValues(
  row: Record<string, unknown>,
  fields: ReportFieldSchema[]
): Record<string, unknown> {
  const formValue: Record<string, unknown> = {};
  for (const field of fields) {
    const col = fieldToColumn(field);
    const raw = row[col];
    if (raw === undefined || raw === null) {
      if (field.defaultValue !== undefined) formValue[field.key] = field.defaultValue;
      else if (field.type === 'repeatable_list') formValue[field.key] = [];
      else if (JSON_FIELD_TYPES.has(field.type)) formValue[field.key] = field.type === 'matrix' ? {} : [];
      else formValue[field.key] = '';
    } else {
      formValue[field.key] = raw;
    }
  }
  return formValue;
}

export async function fetchEntityRecords(table: string): Promise<Record<string, unknown>[]> {
  const { data, error } = await api.from(table).select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []) as Record<string, unknown>[];
}

export async function deleteEntityRecords(table: string, ids: string[]): Promise<void> {
  const { error } = await api.from(table).delete().in('id', ids);
  if (error) throw error;
}

export async function saveEntityFormRecord(
  def: ProcessFormDefinition,
  user: User,
  formValue: Record<string, unknown>,
  editingId?: string | null
): Promise<string> {
  const fields = def.form_schema?.fields || [];
  if (!validateDynamicForm(fields, formValue)) {
    throw new Error('validation_failed');
  }

  const config = getEntityFormConfig(def.slug);
  const entityTable = def.entity_table || config?.entityTable || '';
  // 🔧 FIX: استفاده از formValuesToDbRowAsync برای پشتیبانی از فیلدهای سفارشی
  let row = entityTable
    ? await formValuesToDbRowAsync(formValue, fields, entityTable)
    : formValuesToDbRow(formValue, fields);

  if (!editingId) {
    const extras = config?.onCreate?.(user) || {};
    row = { ...extras, ...row };
    if (config?.trackingPrefix && !row.tracking_code) {
      row.tracking_code = await fetchNextTrackingCode(config.trackingPrefix);
    }
  }

  if (editingId) {
    const { error } = await api.from(def.entity_table).update(row).eq('id', editingId);
    if (error) throw error;
    return editingId;
  }

  const { data, error } = await api.from(def.entity_table).insert(row).select('id').single();
  if (error) throw error;
  const id = data.id as string;

  if (config?.startWorkflow && config.moduleKey && row.tracking_code) {
    const titleField = config.titleField || 'title';
    const titleVal = String(row[titleField] || formValue[titleField] || def.title);
    await startEntityWorkflow(config.moduleKey, user, {
      entityId: id,
      trackingCode: String(row.tracking_code),
      title: `${def.title} — ${titleVal}`.slice(0, 120),
      data: { ...row, id },
    });
  }

  return id;
}

/**
 * دریافت ستون‌های لیست برای SmartTable
 * اگر list_schema تعریف شده باشد از آن استفاده می‌کند، در غیر این صورت ۶ فیلد اول.
 */
export function getListColumns(def: ProcessFormDefinition, fields: ReportFieldSchema[]) {
  const fromSchema = def.list_schema?.columns?.filter(c => c.visible !== false) || [];
  if (fromSchema.length) return fromSchema;
  return fields.slice(0, 6).map(f => ({ key: f.key, label: f.label, visible: true }));
}
