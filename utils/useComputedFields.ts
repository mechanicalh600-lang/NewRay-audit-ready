/**
 * هوک محاسبه فیلدهای computed
 *
 * این هوک فیلدهای computed را ارزیابی می‌کند و مقادیر آنها را در formValue قرار می‌دهد.
 * بر اساس مانیفست معماری: استفاده از expression engine امن (بدون eval).
 */
import { useEffect, useRef } from 'react';
import type { ReportFieldSchema } from '../services/reportDefinitions';
import { evaluateTemplateExpression } from '../services/reportTemplates';
import { shouldShowField } from './fieldConditions';

/**
 * محاسبه مقادیر computed fields
 * هر بار که یکی از فیلدهای وابسته تغییر می‌کند، computed field دوباره محاسبه می‌شود.
 */
export function useComputedFields(
  fields: ReportFieldSchema[],
  formValue: Record<string, unknown>,
  setFieldValue: (key: string, value: unknown) => void
): void {
  const formValueRef = useRef(formValue);
  formValueRef.current = formValue;

  useEffect(() => {
    for (const field of fields) {
      if (field.type !== 'computed' || !field.computed) continue;

      // اگر showIf دارد و شرط برقرار نیست، skip
      if (!shouldShowField(field, formValue)) continue;

      try {
        // ساخت context از مقادیر فعلی فرم
        const context: Record<string, any> = {};
        for (const depKey of field.computed.dependsOn) {
          context[depKey] = formValue[depKey];
        }

        const result = evaluateTemplateExpression(field.computed.expression, context);

        // اعمال format اگر وجود دارد
        let displayValue = result;
        if (field.computed.format && result != null) {
          displayValue = field.computed.format.replace('{{value}}', String(result));
        }

        // فقط اگر مقدار تغییر کرده باشد، set کن (جلوگیری از loop)
        if (formValue[field.key] !== displayValue) {
          setFieldValue(field.key, displayValue);
        }
      } catch (e) {
        // اگر expression خطا دارد، مقدار خالی بگذار
        console.warn(`[computed] Error evaluating field "${field.key}":`, e);
      }
    }
  }, [fields, formValue, setFieldValue]);
}

export default useComputedFields;
