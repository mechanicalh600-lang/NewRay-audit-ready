import { parseShamsiDate } from './index';
import type { ReportFieldSchema } from '../services/reportDefinitions';
import { isFieldRequired, shouldShowField } from './fieldConditions';

export const parseTimeToMinutes = (value: unknown): number => {
  const raw = String(value || '');
  if (!raw.includes(':')) return 0;
  const [h, m] = raw.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
};

const resolveTotalMustEqualValue = (formValue: Record<string, unknown>, key: string): number => {
  const raw = formValue[key] ?? (key === 'shift_duration' ? (formValue.shiftInfo as { shiftDuration?: string })?.shiftDuration : undefined);
  if (raw == null || String(raw).trim() === '') return 0;
  const str = String(raw);
  if (str.includes(':')) return parseTimeToMinutes(str);
  const n = Number(str);
  return Number.isNaN(n) ? 0 : n;
};

/**
 * اعتبارسنجی فرم پویا — نسخه پیشرفته
 * خطاها را به‌صورت آرایه برمی‌گرداند (نه alert)
 */
export function validateDynamicFormWithErrors(
  fields: ReportFieldSchema[],
  formValue: Record<string, unknown>
): { fieldKey: string; message: string }[] {
  const errors: { fieldKey: string; message: string }[] = [];

  for (const field of fields) {
    const value = formValue[field.key];
    const isEmptyBasic = value === undefined || value === null || String(value).trim() === '';
    const isEmptyRepeatable =
      field.type === 'repeatable_list' &&
      (!Array.isArray(value) || value.filter(v => String(v || '').trim()).length === 0);
    const isEmptyMultiSelect =
      field.type === 'multi_select' && (!Array.isArray(value) || value.length === 0);
    const isEmptyTimePair =
      field.type === 'time_pair' &&
      (!value || (!String((value as Record<string, unknown>).workTime || '').trim() && !String((value as Record<string, unknown>).stopTime || '').trim()));
    const isEmptyMatrix =
      field.type === 'matrix' &&
      (!value ||
        !Object.values(value as Record<string, unknown>).some(row =>
          row && Object.values(row as Record<string, unknown>).some(cell => String(cell || '').trim() !== '')
        ));
    const isEmptyAttendance =
      field.type === 'attendance' &&
      (!value ||
        !Object.values((value as { attendanceMap?: Record<string, unknown> }).attendanceMap || {}).some(
          v => v === 'PRESENT' || v === 'LEAVE' || v === 'ABSENT'
        ));

    // فیلدهای computed و file نیازی به validation required ندارند
    if (field.type === 'computed' || field.type === 'file') continue;

    // فیلدهایی که showIf دارند و شرط برقرار نیست، skip شوند
    if (!shouldShowField(field, formValue)) continue;

    // بررسی required با پشتیبانی از requiredIf
    const isRequired = isFieldRequired(field, formValue);

    if (isRequired && ((isEmptyBasic && field.type !== 'multi_select') || isEmptyMultiSelect || isEmptyRepeatable || isEmptyTimePair || isEmptyMatrix || isEmptyAttendance)) {
      errors.push({ fieldKey: field.key, message: `فیلد «${field.label}» الزامی است.` });
      continue;
    }

    if (field.type === 'number' && value !== '' && value !== undefined) {
      const num = Number(value);
      if (Number.isNaN(num)) {
        errors.push({ fieldKey: field.key, message: `فیلد «${field.label}» باید عدد باشد.` });
        continue;
      }
      if (field.validation?.min !== undefined && num < field.validation.min) {
        errors.push({ fieldKey: field.key, message: `حداقل مقدار «${field.label}» برابر ${field.validation.min} است.` });
        continue;
      }
      if (field.validation?.max !== undefined && num > field.validation.max) {
        errors.push({ fieldKey: field.key, message: `حداکثر مقدار «${field.label}» برابر ${field.validation.max} است.` });
        continue;
      }
    }

    if (field.validation?.regex && value && String(value).trim()) {
      try {
        const re = new RegExp(field.validation.regex);
        if (!re.test(String(value))) {
          errors.push({ fieldKey: field.key, message: field.validation.regexMessage || `مقدار «${field.label}» معتبر نیست.` });
          continue;
        }
      } catch {
        // regex نامعتبر — skip
      }
    }

    if (field.type === 'repeatable_section' && field.repeatableSectionConfig) {
      const items = Array.isArray(value) ? value : [];
      const minItems = field.repeatableSectionConfig.minItems || 0;
      if (items.length < minItems) {
        errors.push({ fieldKey: field.key, message: `حداقل ${minItems} ردیف برای «${field.label}» الزامی است.` });
      }
    }

    if ((field.type as string) === 'file' && field.fileConfig && field.required) {
      const files = Array.isArray(value) ? value : (value ? [value] : []);
      if (files.length === 0) {
        errors.push({ fieldKey: field.key, message: `حداقل یک فایل برای «${field.label}» الزامی است.` });
      }
    }

    // Validation ماتریس: totalMustEqualField
    if (field.type === 'matrix' && field.validation?.totalMustEqualField) {
      const matrix = (value || {}) as Record<string, Record<string, unknown>>;
      const expected = resolveTotalMustEqualValue(formValue, field.validation.totalMustEqualField);
      if (expected > 0) {
        const sum = Object.values(matrix).reduce<number>((acc, row) => {
          const rowSum = Object.values(row || {}).reduce<number>((rAcc, cell) => {
            const n = Number(cell);
            return Number.isNaN(n) ? rAcc : rAcc + n;
          }, 0);
          return acc + rowSum;
        }, 0);
        if (sum !== expected) {
          errors.push({ fieldKey: field.key, message: `در «${field.label}»، مجموع ماتریس باید با «${field.validation.totalMustEqualField}» برابر باشد.` });
        }
      }
    }

    // Validation repeatable_list: minItems/maxItems
    if (field.type === 'repeatable_list' && field.repeatableListConfig && Array.isArray(value)) {
      const rows = value.filter(v => String(v || '').trim());
      const minItems = field.repeatableListConfig.minItems;
      const maxItems = field.repeatableListConfig.maxItems;
      if (minItems !== undefined && rows.length < minItems) {
        errors.push({ fieldKey: field.key, message: `تعداد آیتم‌های «${field.label}» باید حداقل ${minItems} باشد.` });
      }
      if (maxItems !== undefined && rows.length > maxItems) {
        errors.push({ fieldKey: field.key, message: `تعداد آیتم‌های «${field.label}» نباید بیشتر از ${maxItems} باشد.` });
      }
    }
  }

  return errors;
}

/**
 * اعتبارسنجی فرم پویا — سازگار با کد قدیمی
 * برمی‌گرداند boolean (true = معتبر)
 */
export function validateDynamicForm(fields: ReportFieldSchema[], formValue: Record<string, unknown>): boolean {
  const errors = validateDynamicFormWithErrors(fields, formValue);
  return errors.length === 0;
}
