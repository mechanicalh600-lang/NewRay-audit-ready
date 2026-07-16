import type { ReportFieldSchema, ReportFormSchema } from '../../services/reportDefinitions';

/** استخراج sections از فیلدها (باکس‌ها و sectionId) برای ذخیره در form_schema */
export const deriveSectionsFromFields = (fields: ReportFieldSchema[]): NonNullable<ReportFormSchema['sections']> => {
  const sectionIds = new Set<string>();
  for (const f of fields) {
    if (f.sectionId && f.sectionId !== '__default__') sectionIds.add(f.sectionId);
  }
  return Array.from(sectionIds).map(id => ({
    id,
    title: id,
    fieldKeys: fields.filter(f => f.sectionId === id && f.type !== 'container').map(f => f.key).filter(Boolean),
    columns: 2 as const,
  }));
};
