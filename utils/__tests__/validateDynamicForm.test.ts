/**
 * تست‌های واحد برای validateDynamicForm
 */
import { describe, it, expect } from 'vitest';
import { validateDynamicForm, validateDynamicFormWithErrors } from '../validateDynamicForm';
import type { ReportFieldSchema } from '../../services/reportDefinitions';

describe('validateDynamicForm — حالت‌های پایه', () => {
  const fields: ReportFieldSchema[] = [
    { id: 'f1', key: 'title', label: 'عنوان', type: 'text', required: true },
    { id: 'f2', key: 'count', label: 'تعداد', type: 'number', required: false, validation: { min: 0, max: 100 } },
  ];

  it('فرم معتبر', () => {
    expect(validateDynamicForm(fields, { title: 'test', count: 5 })).toBe(true);
  });

  it('فیلد الزامی خالی', () => {
    expect(validateDynamicForm(fields, { title: '', count: 5 })).toBe(false);
  });

  it('عدد زیر حداقل', () => {
    expect(validateDynamicForm(fields, { title: 'test', count: -1 })).toBe(false);
  });

  it('عدد بالاتر از حداکثر', () => {
    expect(validateDynamicForm(fields, { title: 'test', count: 200 })).toBe(false);
  });
});

describe('validateDynamicFormWithErrors — خطاهای ساختاریافته', () => {
  const fields: ReportFieldSchema[] = [
    { id: 'f1', key: 'title', label: 'عنوان', type: 'text', required: true },
    { id: 'f2', key: 'email', label: 'ایمیل', type: 'text', validation: { regex: '^[^@]+@[^@]+$', regexMessage: 'ایمیل نامعتبر' } },
  ];

  it('بدون خطا', () => {
    const errors = validateDynamicFormWithErrors(fields, { title: 'test', email: 'a@b.com' });
    expect(errors).toHaveLength(0);
  });

  it('فیلد الزامی خالی', () => {
    const errors = validateDynamicFormWithErrors(fields, { title: '', email: '' });
    expect(errors).toHaveLength(1);
    expect(errors[0].fieldKey).toBe('title');
  });

  it('regex نامعتبر', () => {
    const errors = validateDynamicFormWithErrors(fields, { title: 'test', email: 'invalid' });
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toContain('ایمیل نامعتبر');
  });
});

describe('validateDynamicForm — showIf و requiredIf', () => {
  const fields: ReportFieldSchema[] = [
    { id: 'f1', key: 'status', label: 'وضعیت', type: 'select', required: true, options: [{ label: 'درخواست', value: 'REQUEST' }, { label: 'انجام شد', value: 'DONE' }] },
    { id: 'f2', key: 'repair_notes', label: 'یادداشت تعمیر', type: 'textarea',
      showIf: { field: 'status', op: 'eq', value: 'DONE' },
      requiredIf: { field: 'status', op: 'eq', value: 'DONE' },
    },
  ];

  it('فیلد مخفی skip می‌شود', () => {
    // status = REQUEST → repair_notes مخفی است → نباید خطا بدهد حتی اگر خالی باشد
    expect(validateDynamicForm(fields, { status: 'REQUEST', repair_notes: '' })).toBe(true);
  });

  it('فیلد شرطی الزامی وقتی نمایش داده شده', () => {
    // status = DONE → repair_notes نمایش داده شده و الزامی است
    expect(validateDynamicForm(fields, { status: 'DONE', repair_notes: '' })).toBe(false);
  });

  it('فیلد شرطی پر شده', () => {
    expect(validateDynamicForm(fields, { status: 'DONE', repair_notes: 'تعمیر شد' })).toBe(true);
  });
});
