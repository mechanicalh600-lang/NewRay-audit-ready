import type { ReportFieldSchema, ReportFormSchema } from '../services/reportDefinitions';
import type { WorkflowStep } from '../types';

const FIELD_TYPES = new Set([
  'text', 'number', 'date', 'select', 'multi_select', 'radio', 'lookup',
  'textarea', 'checkbox', 'time', 'repeatable_list', 'time_pair', 'matrix', 'attendance', 'container',
]);

const isObject = (v: unknown): v is Record<string, unknown> =>
  v != null && typeof v === 'object' && !Array.isArray(v);

const isNonEmptyString = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0;

export class DesignJsonValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DesignJsonValidationError';
  }
}

const assertUniqueFieldKeys = (fields: ReportFieldSchema[]) => {
  const seen = new Set<string>();
  for (const field of fields) {
    const key = String(field.key || '').trim();
    if (!key) {
      throw new DesignJsonValidationError('هر فیلد باید کلید (key) داشته باشد.');
    }
    if (seen.has(key)) {
      throw new DesignJsonValidationError(`کلید فیلد «${key}» تکراری است.`);
    }
    seen.add(key);
    if (!isNonEmptyString(field.label)) {
      throw new DesignJsonValidationError(`فیلد «${key}» باید برچسب داشته باشد.`);
    }
    if (!FIELD_TYPES.has(field.type)) {
      throw new DesignJsonValidationError(`نوع فیلد «${field.type}» برای «${key}» معتبر نیست.`);
    }
    if (field.type === 'lookup') {
      const cfg = field.lookupConfig;
      if (!cfg?.table || !cfg?.valueField || !cfg?.labelField) {
        throw new DesignJsonValidationError(`فیلد lookup «${key}» باید table، valueField و labelField داشته باشد.`);
      }
    }
    if ((field.type === 'select' || field.type === 'multi_select' || field.type === 'radio') && !field.options?.length) {
      throw new DesignJsonValidationError(`فیلد «${key}» از نوع ${field.type} باید حداقل یک گزینه داشته باشد.`);
    }
  }
};

export const validateFormSchema = (schema: unknown, context = 'form_schema'): ReportFormSchema => {
  if (!isObject(schema)) {
    throw new DesignJsonValidationError(`${context} باید یک شیء JSON باشد.`);
  }
  const fields = Array.isArray(schema.fields) ? (schema.fields as ReportFieldSchema[]) : [];
  assertUniqueFieldKeys(fields);

  if (schema.tabs != null && !Array.isArray(schema.tabs)) {
    throw new DesignJsonValidationError('tabs باید آرایه باشد.');
  }
  if (schema.groups != null && !Array.isArray(schema.groups)) {
    throw new DesignJsonValidationError('groups باید آرایه باشد.');
  }
  if (schema.sections != null && !Array.isArray(schema.sections)) {
    throw new DesignJsonValidationError('sections باید آرایه باشد.');
  }

  return {
    renderer: schema.renderer as ReportFormSchema['renderer'],
    fields,
    tabs: schema.tabs as ReportFormSchema['tabs'],
    groups: schema.groups as ReportFormSchema['groups'],
    sections: schema.sections as ReportFormSchema['sections'],
  };
};

export const validateWorkflowDefinitionJson = (
  definitionJson: unknown,
  context = 'definition_json'
): { steps: WorkflowStep[]; moduleKey: string } => {
  if (!isObject(definitionJson)) {
    throw new DesignJsonValidationError(`${context} باید یک شیء JSON باشد.`);
  }
  const moduleKey = String(definitionJson.moduleKey || '').trim();
  if (!moduleKey) {
    throw new DesignJsonValidationError('moduleKey در definition_json الزامی است.');
  }
  if (!Array.isArray(definitionJson.steps)) {
    throw new DesignJsonValidationError('steps باید آرایه باشد.');
  }
  const steps = definitionJson.steps as WorkflowStep[];
  if (!steps.length) {
    throw new DesignJsonValidationError('گردش کار باید حداقل یک مرحله داشته باشد.');
  }

  const stepIds = new Set<string>();
  for (const step of steps) {
    if (!isNonEmptyString(step.id)) {
      throw new DesignJsonValidationError('هر مرحله باید id داشته باشد.');
    }
    if (stepIds.has(step.id)) {
      throw new DesignJsonValidationError(`شناسه مرحله «${step.id}» تکراری است.`);
    }
    stepIds.add(step.id);
    if (!isNonEmptyString(step.title)) {
      throw new DesignJsonValidationError(`مرحله «${step.id}» باید عنوان داشته باشد.`);
    }
    if (!isNonEmptyString(step.statusCode)) {
      throw new DesignJsonValidationError(`مرحله «${step.id}» باید statusCode داشته باشد.`);
    }
    if (!Array.isArray(step.actions)) {
      throw new DesignJsonValidationError(`actions مرحله «${step.id}» باید آرایه باشد.`);
    }
    for (const action of step.actions) {
      if (!isNonEmptyString(action.id) || !isNonEmptyString(action.label)) {
        throw new DesignJsonValidationError(`هر action در مرحله «${step.id}» باید id و label داشته باشد.`);
      }
      if (action.nextStepId !== 'FINISH' && !stepIds.has(action.nextStepId) && !steps.some(s => s.id === action.nextStepId)) {
        // nextStepId may reference a step defined later — collect all ids first
      }
    }
  }

  for (const step of steps) {
    for (const action of step.actions || []) {
      if (action.nextStepId !== 'FINISH' && !stepIds.has(action.nextStepId)) {
        throw new DesignJsonValidationError(
          `action «${action.label}» در مرحله «${step.id}» به مرحله نامعتبر «${action.nextStepId}» اشاره می‌کند.`
        );
      }
      for (const cond of action.conditions || []) {
        if (cond.nextStepId !== 'FINISH' && !stepIds.has(cond.nextStepId)) {
          throw new DesignJsonValidationError(
            `شرط در action «${action.label}» به مرحله نامعتبر «${cond.nextStepId}» اشاره می‌کند.`
          );
        }
      }
    }
  }

  return { steps, moduleKey };
};

export const validateReportTemplateBody = (body: unknown, context = 'template body'): Record<string, unknown> => {
  if (!isObject(body)) {
    throw new DesignJsonValidationError(`${context} باید یک شیء JSON باشد.`);
  }
  if (body.elements != null && !Array.isArray(body.elements)) {
    throw new DesignJsonValidationError('elements در قالب گزارش باید آرایه باشد.');
  }
  if (body.datasets != null && !Array.isArray(body.datasets)) {
    throw new DesignJsonValidationError('datasets در قالب گزارش باید آرایه باشد.');
  }
  if (body.parameters != null && !Array.isArray(body.parameters)) {
    throw new DesignJsonValidationError('parameters در قالب گزارش باید آرایه باشد.');
  }
  if (body.pageSettings != null && !isObject(body.pageSettings)) {
    throw new DesignJsonValidationError('pageSettings در قالب گزارش باید شیء باشد.');
  }
  return body;
};
