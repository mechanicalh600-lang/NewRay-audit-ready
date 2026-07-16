/**
 * تست‌های واحد برای Expression Engine — ارزیاب عبارات امن
 */
import { describe, it, expect } from 'vitest';
import { evaluateTemplateExpression } from '../reportTemplates';

describe('Expression Engine — safeEvalExpression', () => {
  // ===== عملیات算算 =====

  it('جمع ساده', () => {
    expect(evaluateTemplateExpression('1 + 2', {})).toBe(3);
  });

  it('تفریق', () => {
    expect(evaluateTemplateExpression('10 - 4', {})).toBe(6);
  });

  it('ضرب', () => {
    expect(evaluateTemplateExpression('6 * 7', {})).toBe(42);
  });

  it('تقسیم', () => {
    expect(evaluateTemplateExpression('20 / 4', {})).toBe(5);
  });

  it('تقسیم بر صفر → 0 (safe)', () => {
    expect(evaluateTemplateExpression('10 / 0', {})).toBe(0);
  });

  it('باقیمانده', () => {
    expect(evaluateTemplateExpression('10 % 3', {})).toBe(1);
  });

  it('ترکیب عملیات', () => {
    expect(evaluateTemplateExpression('2 + 3 * 4', {})).toBe(14);
  });

  it('پرانتز', () => {
    expect(evaluateTemplateExpression('(2 + 3) * 4', {})).toBe(20);
  });

  // ===== متغیرها =====

  it('متغیر ساده', () => {
    expect(evaluateTemplateExpression('a + b', { a: 10, b: 20 })).toBe(30);
  });

  it('متغیر رشته‌ای', () => {
    expect(evaluateTemplateExpression("name + ' world'", { name: 'hello' })).toBe('hello world');
  });

  // ===== مقایسه =====

  it('بزرگتر از', () => {
    expect(evaluateTemplateExpression('5 > 3', {})).toBe(true);
  });

  it('کوچکتر یا مساوی', () => {
    expect(evaluateTemplateExpression('3 <= 3', {})).toBe(true);
  });

  it('مساوی', () => {
    expect(evaluateTemplateExpression('5 === 5', {})).toBe(true);
  });

  it('نامساوی', () => {
    expect(evaluateTemplateExpression('5 !== 6', {})).toBe(true);
  });

  // ===== منطقی =====

  it('AND', () => {
    expect(evaluateTemplateExpression('true && false', {})).toBe(false);
  });

  it('OR', () => {
    expect(evaluateTemplateExpression('true || false', {})).toBe(true);
  });

  it('NOT', () => {
    expect(evaluateTemplateExpression('!false', {})).toBe(true);
  });

  // ===== توابع =====

  it('IF true', () => {
    expect(evaluateTemplateExpression('IF(1 > 0, "yes", "no")', {})).toBe('yes');
  });

  it('IF false', () => {
    expect(evaluateTemplateExpression('IF(1 < 0, "yes", "no")', {})).toBe('no');
  });

  it('SUM', () => {
    expect(evaluateTemplateExpression('SUM(1, 2, 3)', {})).toBe(6);
  });

  it('ROUND', () => {
    expect(evaluateTemplateExpression('ROUND(3.14159 * 100, 2)', {})).toBe(314.16);
  });

  // ===== امنیت =====

  it('code injection — window', () => {
    expect(evaluateTemplateExpression('window.location', {})).toBe(null);
  });

  it('code injection — eval', () => {
    expect(evaluateTemplateExpression('eval("1+1")', {})).toBe(null);
  });

  it('code injection — constructor', () => {
    expect(evaluateTemplateExpression('{}.constructor', {})).toBe(null);
  });

  it('expression خالی', () => {
    expect(evaluateTemplateExpression('', {})).toBe(null);
  });

  it('expression نامعتبر', () => {
    expect(evaluateTemplateExpression('@@@invalid@@@', {})).toBe(null);
  });
});
