/**
 * سرویس مدیریت نسخه‌های فرم — Publish/Draft system
 *
 * این سرویس ارتباط Designer‌ها را با جداول versioning برقرار می‌کند.
 * بر اساس مانیفست معماری: append-only versioning + draft/publish separation.
 *
 * جریان کار:
 *   1. ادمین فرم را ویرایش می‌کند → Draft
 *   2. ادمین دکمه Publish را می‌زند → نسخه جدید در report_definition_versions
 *   3. رکوردهای جدید از نسخه published استفاده می‌کنند
 *   4. رکوردهای قدیمی با snapshot خودشان باقی می‌مانند
 */
import { api } from '../apiClient';
import type { ReportFormSchema, ReportFieldSchema } from './reportDefinitions';

// ===== Types =====

export interface FormVersion {
  id: string;
  version: number;
  is_published: boolean;
  published_by: string | null;
  published_at: string | null;
  created_by: string | null;
  created_at: string;
  form_schema: ReportFormSchema;
  list_schema: unknown;
}

export interface PublishResult {
  ok: boolean;
  version: number;
  message: string;
}

// ===== Report Definitions =====

/**
 * دریافت نسخه‌های یک تعریف گزارش
 */
export async function getReportDefinitionVersions(definitionId: string): Promise<FormVersion[]> {
  const { data, error } = await api
    .from('report_definition_versions')
    .select('id, version, is_published, published_by, published_at, created_by, created_at, form_schema, list_schema')
    .eq('definition_id', definitionId)
    .order('version', { ascending: false });
  if (error) throw error;
  return (data || []) as unknown as FormVersion[];
}

/**
 * ذخیره Draft — ایجاد نسخه جدید بدون انتشار
 */
export async function saveReportDefinitionDraft(
  definitionId: string,
  formSchema: ReportFormSchema,
  listSchema: unknown,
  createdBy: string
): Promise<{ version: number }> {
  // دریافت آخرین نسخه
  const { data: versions } = await api
    .from('report_definition_versions')
    .select('version')
    .eq('definition_id', definitionId)
    .order('version', { ascending: false })
    .limit(1);

  const nextVersion = (versions && versions.length > 0 ? (versions[0] as any).version + 1 : 1);

  // درج نسخه جدید (draft)
  const { error } = await api.from('report_definition_versions').insert({
    definition_id: definitionId,
    version: nextVersion,
    form_schema: formSchema,
    list_schema: listSchema || { columns: [] },
    is_published: false,
    created_by: createdBy,
  });

  if (error) throw error;

  // به‌روزرسانی report_definitions با نسخه جدید
  await api
    .from('report_definitions')
    .update({
      form_schema: formSchema,
      version: nextVersion,
      updated_at: new Date().toISOString(),
      updated_by: createdBy,
    })
    .eq('id', definitionId);

  return { version: nextVersion };
}

/**
 * انتشار یک نسخه — Publish
 */
export async function publishReportDefinition(
  definitionId: string,
  version: number,
  publishedBy: string
): Promise<PublishResult> {
  const { data, error } = await api.rpc('publish_report_definition_version', {
    p_definition_id: definitionId,
    p_version: version,
    p_published_by: publishedBy,
  });
  if (error) throw error;
  return {
    ok: Boolean(data),
    version,
    message: data ? `نسخه ${version} منتشر شد` : 'انتشار ناموفق بود',
  };
}

/**
 * دریافت schema منتشرشده فعلی
 */
export async function getPublishedSchema(definitionId: string): Promise<ReportFormSchema | null> {
  const { data, error } = await api.rpc('get_published_report_schema', {
    p_definition_id: definitionId,
  });
  if (error) throw error;
  return (data as ReportFormSchema) || null;
}

// ===== Process Form Definitions =====

/**
 * دریافت نسخه‌های یک فرم فرآیند
 */
export async function getProcessFormVersions(moduleId: string): Promise<FormVersion[]> {
  const { data, error } = await api
    .from('process_form_versions')
    .select('id, version, is_published, published_by, published_at, created_by, created_at, form_schema, list_schema')
    .eq('module_id', moduleId)
    .order('version', { ascending: false });
  if (error) throw error;
  return (data || []) as unknown as FormVersion[];
}

/**
 * ذخیره Draft فرم فرآیند
 */
export async function saveProcessFormDraft(
  moduleId: string,
  formSchema: ReportFormSchema,
  listSchema: unknown,
  createdBy: string
): Promise<{ version: number }> {
  const { data: versions } = await api
    .from('process_form_versions')
    .select('version')
    .eq('module_id', moduleId)
    .order('version', { ascending: false })
    .limit(1);

  const nextVersion = (versions && versions.length > 0 ? (versions[0] as any).version + 1 : 1);

  const { error } = await api.from('process_form_versions').insert({
    module_id: moduleId,
    version: nextVersion,
    form_schema: formSchema,
    list_schema: listSchema || { columns: [] },
    is_published: false,
    created_by: createdBy,
  });

  if (error) throw error;

  await api
    .from('process_modules')
    .update({
      form_schema: formSchema,
      form_version: nextVersion,
      updated_at: new Date().toISOString(),
      updated_by: createdBy,
    })
    .eq('id', moduleId);

  return { version: nextVersion };
}

/**
 * انتشار فرم فرآیند
 */
export async function publishProcessForm(
  moduleId: string,
  version: number,
  publishedBy: string
): Promise<PublishResult> {
  const { data, error } = await api.rpc('publish_process_form_version', {
    p_module_id: moduleId,
    p_version: version,
    p_published_by: publishedBy,
  });
  if (error) throw error;
  return {
    ok: Boolean(data),
    version,
    message: data ? `نسخه ${version} منتشر شد` : 'انتشار ناموفق بود',
  };
}

/**
 * ثبت رکورد با snapshot خودکار
 */
export async function saveReportRecordWithSnapshot(
  definitionId: string,
  payload: Record<string, unknown>,
  trackingCode?: string,
  reportDate?: string,
  createdBy?: string
): Promise<string> {
  const { data, error } = await api.rpc('save_report_with_snapshot', {
    p_definition_id: definitionId,
    p_payload: payload,
    p_tracking_code: trackingCode || null,
    p_report_date: reportDate || null,
    p_created_by: createdBy || null,
  });
  if (error) throw error;
  return data as string;
}
