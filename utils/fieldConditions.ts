/**
 * ارزیاب شرایط نمایش و الزامی بودن فیلدها
 *
 * این ماژول شرایط showIf و requiredIf را ارزیابی می‌کند.
 * بر اساس مانیفست معماری: Metadata-Driven، بدون کد hardcoded.
 */
import type { ReportFieldSchema } from '../services/reportDefinitions';

type ConditionOp = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'in';

interface Condition {
  field: string;
  op: ConditionOp;
  value: any;
}

/**
 * ارزیابی یک شرط
 */
export function evaluateCondition(condition: Condition, formValue: Record<string, unknown>): boolean {
  const fieldValue = formValue[condition.field];
  const targetValue = condition.value;

  switch (condition.op) {
    case 'eq':
      return String(fieldValue ?? '') === String(targetValue ?? '');

    case 'neq':
      return String(fieldValue ?? '') !== String(targetValue ?? '');

    case 'gt': {
      const n1 = Number(fieldValue);
      const n2 = Number(targetValue);
      return !Number.isNaN(n1) && !Number.isNaN(n2) && n1 > n2;
    }

    case 'gte': {
      const n1 = Number(fieldValue);
      const n2 = Number(targetValue);
      return !Number.isNaN(n1) && !Number.isNaN(n2) && n1 >= n2;
    }

    case 'lt': {
      const n1 = Number(fieldValue);
      const n2 = Number(targetValue);
      return !Number.isNaN(n1) && !Number.isNaN(n2) && n1 < n2;
    }

    case 'lte': {
      const n1 = Number(fieldValue);
      const n2 = Number(targetValue);
      return !Number.isNaN(n1) && !Number.isNaN(n2) && n1 <= n2;
    }

    case 'contains':
      if (Array.isArray(fieldValue)) {
        return fieldValue.includes(targetValue);
      }
      return String(fieldValue ?? '').includes(String(targetValue ?? ''));

    case 'in':
      if (Array.isArray(targetValue)) {
        return targetValue.includes(fieldValue);
      }
      return false;

    default:
      return true;
  }
}

/**
 * آیا فیلد باید نمایش داده شود؟ (بر اساس showIf)
 */
export function shouldShowField(field: ReportFieldSchema, formValue: Record<string, unknown>): boolean {
  if (!field.showIf) return true;
  return evaluateCondition(field.showIf, formValue);
}

/**
 * آیا فیلد الزامی است؟ (بر اساس required و requiredIf)
 */
export function isFieldRequired(field: ReportFieldSchema, formValue: Record<string, unknown>): boolean {
  // اگر required استاتیک true باشد
  if (field.required) return true;

  // اگر requiredIf دارد
  if (field.requiredIf) {
    return evaluateCondition(field.requiredIf, formValue);
  }

  return false;
}

/**
 * فیلتر کردن فیلدها برای نمایش (بر اساس showIf و permissions)
 */
export function getVisibleFields(
  fields: ReportFieldSchema[],
  formValue: Record<string, unknown>,
  userRole?: string
): ReportFieldSchema[] {
  return fields.filter((field) => {
    // بررسی showIf
    if (!shouldShowField(field, formValue)) return false;

    // بررسی permissions
    if (field.permissions?.view && field.permissions.view.length > 0) {
      if (!userRole || !field.permissions.view.includes(userRole)) {
        return false;
      }
    }

    return true;
  });
}

/**
 * دریافت فیلدهایی که کاربر می‌تواند ویرایش کند
 */
export function getEditableFields(
  fields: ReportFieldSchema[],
  userRole?: string
): ReportFieldSchema[] {
  return fields.filter((field) => {
    // فیلدهای readOnly قابل ویرایش نیستند
    if (field.readOnly) return false;

    // فیلدهای computed قابل ویرایش نیستند
    if (field.type === 'computed') return false;

    // بررسی permissions
    if (field.permissions?.edit && field.permissions.edit.length > 0) {
      if (!userRole || !field.permissions.edit.includes(userRole)) {
        return false;
      }
    }

    return true;
  });
}
