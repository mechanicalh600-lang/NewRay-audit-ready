-- ============================================================================
-- RC3-4: Metadata Registry — مرکز واحد metadata
-- ============================================================================
-- مشکل: metadata در ۷ جدول پراکنده است:
--   report_definitions, process_modules, workflow_definitions,
--   app_settings, coding_formats, field_column_mappings, permission_definitions
--
-- راهکار: یک view مرکزی که همه metadata را یک‌جا در دسترس قرار می‌دهد.
-- این view فقط خواندنی است و برای discovery و validation استفاده می‌شود.
-- ============================================================================

CREATE OR REPLACE VIEW public.v_metadata_registry AS
SELECT
  'report_definition'::text AS metadata_type,
  rd.id::text AS metadata_id,
  rd.slug AS metadata_key,
  rd.title AS metadata_title,
  rd.is_active AS is_active,
  rd.version AS current_version,
  rd.published_version AS published_version,
  rd.form_schema AS schema_json,
  rd.category AS category,
  'report_definitions'::text AS source_table
FROM public.report_definitions rd

UNION ALL

SELECT
  'process_module'::text,
  pm.id::text,
  pm.slug,
  pm.title,
  pm.is_active,
  COALESCE(pm.form_version, 1),
  COALESCE(pm.published_form_version, 0),
  pm.form_schema,
  pm.module_key,
  'process_modules'::text
FROM public.process_modules pm

UNION ALL

SELECT
  'workflow_definition'::text,
  wd.id::text,
  wd.process_module_slug,
  wd.title,
  wd.is_active,
  wd.version,
  CASE WHEN wd.is_published THEN wd.version ELSE 0 END,
  wd.definition_json,
  NULL::text,
  'workflow_definitions'::text
FROM public.workflow_definitions wd

UNION ALL

SELECT
  'coding_format'::text,
  cf.id::text,
  cf.prefix_value,
  cf.label,
  true,
  1,
  1,
  NULL::jsonb,
  cf.linked_to,
  'coding_formats'::text
FROM public.coding_formats cf

UNION ALL

SELECT
  'permission_definition'::text,
  pd.key::text,
  pd.key,
  pd.label_fa,
  true,
  1,
  1,
  NULL::jsonb,
  NULL::text,
  'permission_definitions'::text
FROM public.permission_definitions pd;

GRANT SELECT ON public.v_metadata_registry TO newray_app;

COMMENT ON VIEW public.v_metadata_registry IS 'مرکز واحد metadata — تمام تعاریف سیستم در یک view';

-- ============================================================================
-- جدول metadata_audit — تغییرات metadata لاگ می‌شود
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.metadata_audit (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  metadata_type text NOT NULL,
  metadata_id text NOT NULL,
  metadata_key text,
  action text NOT NULL CHECK (action IN ('CREATE', 'UPDATE', 'PUBLISH', 'DELETE')),
  old_version integer,
  new_version integer,
  changed_by text,
  changed_at timestamptz DEFAULT now() NOT NULL,
  changes jsonb
);

CREATE INDEX IF NOT EXISTS idx_metadata_audit_type_id ON public.metadata_audit(metadata_type, metadata_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_metadata_audit_changed_by ON public.metadata_audit(changed_by, changed_at DESC);

ALTER TABLE public.metadata_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.metadata_audit FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS metadata_audit_admin ON public.metadata_audit;
CREATE POLICY metadata_audit_admin ON public.metadata_audit
  FOR SELECT TO newray_app
  USING (public.app_is_admin());

COMMENT ON TABLE public.metadata_audit IS 'audit trail برای تغییرات metadata —誰، چه‌変更ی، کِی';

-- اضافه‌کردن به ALLOWED_TABLES در بک‌اند (در کد انجام می‌شود)
