/**
 * تست‌های واحد برای Field Conditions — showIf, requiredIf
 */
import { describe, it, expect } from 'vitest';
import { evaluateCondition, shouldShowField, isFieldRequired } from '../fieldConditions';
import type { ReportFieldSchema } from '../../services/reportDefinitions';

describe('Field Conditions — evaluateCondition', () => {
  const formValue = { status: 'REQUEST', priority: 'HIGH', count: 5, tags: ['urgent', 'tech'] };

  it('eq — برابر', () => {
    expect(evaluateCondition({ field: 'status', op: 'eq', value: 'REQUEST' }, formValue)).toBe(true);
    expect(evaluateCondition({ field: 'status', op: 'eq', value: 'DONE' }, formValue)).toBe(false);
  });

  it('neq — نامساوی', () => {
    expect(evaluateCondition({ field: 'status', op: 'neq', value: 'DONE' }, formValue)).toBe(true);
  });

  it('gt — بزرگتر', () => {
    expect(evaluateCondition({ field: 'count', op: 'gt', value: 3 }, formValue)).toBe(true);
    expect(evaluateCondition({ field: 'count', op: 'gt', value: 5 }, formValue)).toBe(false);
  });

  it('gte — بزرگتر یا مساوی', () => {
    expect(evaluateCondition({ field: 'count', op: 'gte', value: 5 }, formValue)).toBe(true);
  });

  it('lt — کوچکتر', () => {
    expect(evaluateCondition({ field: 'count', op: 'lt', value: 10 }, formValue)).toBe(true);
  });

  it('lte — کوچکتر یا مساوی', () => {
    expect(evaluateCondition({ field: 'count', op: 'lte', value: 5 }, formValue)).toBe(true);
  });

  it('contains — در آرایه', () => {
    expect(evaluateCondition({ field: 'tags', op: 'contains', value: 'urgent' }, formValue)).toBe(true);
    expect(evaluateCondition({ field: 'tags', op: 'contains', value: 'low' }, formValue)).toBe(false);
  });

  it('contains — در رشته', () => {
    expect(evaluateCondition({ field: 'status', op: 'contains', value: 'REQ' }, formValue)).toBe(true);
  });

  it('in — در لیست', () => {
    expect(evaluateCondition({ field: 'status', op: 'in', value: ['REQUEST', 'DONE'] }, formValue)).toBe(true);
    expect(evaluateCondition({ field: 'status', op: 'in', value: ['DONE', 'CLOSED'] }, formValue)).toBe(false);
  });
});

describe('Field Conditions — shouldShowField', () => {
  const field: ReportFieldSchema = {
    id: 'f1',
    key: 'repair_notes',
    label: 'یادداشت تعمیر',
    type: 'textarea',
    showIf: { field: 'status', op: 'eq', value: 'IN_PROGRESS' },
  };

  it('نمایش وقتی شرط برقرار است', () => {
    expect(shouldShowField(field, { status: 'IN_PROGRESS' })).toBe(true);
  });

  it('مخفی وقتی شرط برقرار نیست', () => {
    expect(shouldShowField(field, { status: 'REQUEST' })).toBe(false);
  });

  it('نمایش وقتی showIf ندارد', () => {
    const noConditionField: ReportFieldSchema = {
      id: 'f2', key: 'title', label: 'عنوان', type: 'text',
    };
    expect(shouldShowField(noConditionField, {})).toBe(true);
  });
});

describe('Field Conditions — isFieldRequired', () => {
  it('required استاتیک true', () => {
    const field: ReportFieldSchema = {
      id: 'f1', key: 'title', label: 'عنوان', type: 'text', required: true,
    };
    expect(isFieldRequired(field, {})).toBe(true);
  });

  it('required استاتیک false', () => {
    const field: ReportFieldSchema = {
      id: 'f1', key: 'title', label: 'عنوان', type: 'text', required: false,
    };
    expect(isFieldRequired(field, {})).toBe(false);
  });

  it('requiredIf شرط برقرار', () => {
    const field: ReportFieldSchema = {
      id: 'f1', key: 'repair_notes', label: 'یادداشت', type: 'textarea',
      requiredIf: { field: 'status', op: 'eq', value: 'DONE' },
    };
    expect(isFieldRequired(field, { status: 'DONE' })).toBe(true);
  });

  it('requiredIf شرط برقرار نیست', () => {
    const field: ReportFieldSchema = {
      id: 'f1', key: 'repair_notes', label: 'یادداشت', type: 'textarea',
      requiredIf: { field: 'status', op: 'eq', value: 'DONE' },
    };
    expect(isFieldRequired(field, { status: 'REQUEST' })).toBe(false);
  });
});
