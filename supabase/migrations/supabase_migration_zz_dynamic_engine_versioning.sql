-- ============================================================================
-- فاز ۱B: موتور داینامیک — Versioning و Snapshot واقعی
-- ============================================================================
-- این migration زیرساخت versioning و snapshot را برای موتور داینامیک می‌سازد.
-- بر اساس مانیفست معماری: append-only versioning + schema snapshot
--
-- ساختار:
--   report_definitions (1) ───< report_definition_versions (N)
--       │                              │
--       │                              │ form_schema (JSON)
--       │                              │ version (int)
--       │                              │ is_published (bool)
--       │
--       └──< report_records (N)
--                 │
--                 │ payload (JSON)
--                 │ schema_snapshot (JSON) ← کپی schema در زمان ثبت
--                 │ definition_version (int)
--
--   process_modules (1) ───< process_form_versions (N)
--       │
--       └──< cartable_items (N)
--                 │
--                 │ data (JSON)
--                 │ form_schema_snapshot (JSON) ← کپی schema در زمان ثبت
-- ============================================================================

-- ============================================================================
-- ۱) جدول report_definition_versions — Versioning append-only برای تعاریف گزارش
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.report_definition_versions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  definition_id uuid NOT NULL REFERENCES public.report_definitions(id) ON DELETE CASCADE,
  version integer NOT NULL,
  form_schema jsonb NOT NULL DEFAULT '{"fields": []}'::jsonb,
  list_schema jsonb NOT NULL DEFAULT '{"columns": []}'::jsonb,
  template_schema jsonb NOT NULL DEFAULT '{}'::jsonb,
  data_source jsonb NOT NULL DEFAULT '{"mode": "generic", "table": "report_records"}'::jsonb,
  is_published boolean NOT NULL DEFAULT false,
  published_by text,
  published_at timestamptz,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT report_definition_versions_definition_id_version_key UNIQUE (definition_id, version)
);

CREATE INDEX IF NOT EXISTS idx_rdv_definition_id ON public.report_definition_versions(definition_id);
CREATE INDEX IF NOT EXISTS idx_rdv_published ON public.report_definition_versions(definition_id, is_published) WHERE is_published = true;

COMMENT ON TABLE public.report_definition_versions IS 'نسخه‌های append-only تعاریف گزارش — هر تغییر یک نسخه جدید می‌سازد';

-- ============================================================================
-- ۲) مهاجرت داده‌های موجود به report_definition_versions
-- ============================================================================
INSERT INTO public.report_definition_versions (definition_id, version, form_schema, list_schema, template_schema, data_source, is_published, published_by, published_at, created_by, created_at)
SELECT
  rd.id,
  rd.version,
  rd.form_schema,
  rd.list_schema,
  rd.template_schema,
  rd.data_source,
  CASE WHEN rd.published_version > 0 THEN true ELSE false END,
  rd.updated_by,
  CASE WHEN rd.published_version > 0 THEN rd.updated_at ELSE NULL END,
  rd.created_by,
  rd.created_at
FROM public.report_definitions rd
WHERE NOT EXISTS (
  SELECT 1 FROM public.report_definition_versions rdv
  WHERE rdv.definition_id = rd.id AND rdv.version = rd.version
);

-- ============================================================================
-- ۳) ستون schema_snapshot در report_records — ذخیره schema در زمان ثبت
-- ============================================================================
ALTER TABLE public.report_records ADD COLUMN IF NOT EXISTS schema_snapshot jsonb;
ALTER TABLE public.report_records ADD COLUMN IF NOT EXISTS definition_version integer;

-- ایندکس برای query بر اساس version
CREATE INDEX IF NOT EXISTS idx_report_records_definition_version
  ON public.report_records(definition_id, definition_version)
  WHERE definition_version IS NOT NULL;

COMMENT ON COLUMN public.report_records.schema_snapshot IS 'کپی form_schema در زمان ثبت رکورد — برای رندر صحیح رکوردهای قدیمی';
COMMENT ON COLUMN public.report_records.definition_version IS 'نسخه تعریف گزارش در زمان ثبت';

-- ============================================================================
-- ۴) جدول process_form_versions — Versioning append-only برای فرم‌های فرآیند
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.process_form_versions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  module_id uuid NOT NULL REFERENCES public.process_modules(id) ON DELETE CASCADE,
  version integer NOT NULL,
  form_schema jsonb NOT NULL DEFAULT '{"tabs": [], "fields": [], "groups": []}'::jsonb,
  list_schema jsonb NOT NULL DEFAULT '{"columns": []}'::jsonb,
  is_published boolean NOT NULL DEFAULT false,
  published_by text,
  published_at timestamptz,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT process_form_versions_module_id_version_key UNIQUE (module_id, version)
);

CREATE INDEX IF NOT EXISTS idx_pfv_module_id ON public.process_form_versions(module_id);
CREATE INDEX IF NOT EXISTS idx_pfv_published ON public.process_form_versions(module_id, is_published) WHERE is_published = true;

COMMENT ON TABLE public.process_form_versions IS 'نسخه‌های append-only فرم‌های فرآیند — هر تغییر یک نسخه جدید می‌سازد';

-- ============================================================================
-- ۵) مهاجرت داده‌های موجود به process_form_versions
-- ============================================================================
INSERT INTO public.process_form_versions (module_id, version, form_schema, list_schema, is_published, published_by, published_at, created_by, created_at)
SELECT
  pm.id,
  COALESCE(pm.form_version, 1),
  pm.form_schema,
  pm.list_schema,
  CASE WHEN pm.published_form_version > 0 THEN true ELSE false END,
  pm.updated_by,
  CASE WHEN pm.published_form_version > 0 THEN pm.updated_at ELSE NULL END,
  pm.created_by,
  pm.created_at
FROM public.process_modules pm
WHERE NOT EXISTS (
  SELECT 1 FROM public.process_form_versions pfv
  WHERE pfv.module_id = pm.id AND pfv.version = COALESCE(pm.form_version, 1)
);

-- ============================================================================
-- ۶) ستون form_schema_snapshot در cartable_items — ذخیره schema در زمان ثبت
-- ============================================================================
ALTER TABLE public.cartable_items ADD COLUMN IF NOT EXISTS form_schema_snapshot jsonb;
ALTER TABLE public.cartable_items ADD COLUMN IF NOT EXISTS form_version integer;

COMMENT ON COLUMN public.cartable_items.form_schema_snapshot IS 'کپی form_schema در زمان ایجاد آیتم کارتابل — برای رندر صحیح داده‌های قدیمی';
COMMENT ON COLUMN public.cartable_items.form_version IS 'نسخه فرم در زمان ایجاد آیتم';

-- ============================================================================
-- ۷) اصلاح cartable_items.workflow_id به uuid + FK
-- ============================================================================
-- مشکل: workflow_id از نوع text بدون FK
-- راه‌حل: تبدیل به uuid + FK به workflow_definitions

-- ستون جدید uuid
ALTER TABLE public.cartable_items ADD COLUMN IF NOT EXISTS workflow_uuid uuid;

-- کپی داده‌های معتبر از workflow_id به workflow_uuid
-- 🔧 FIX: workflow_id ممکن است uuid باشد (بعد از migration قبلی) — ::text برای regex
UPDATE public.cartable_items
SET workflow_uuid = workflow_id::uuid
WHERE workflow_id IS NOT NULL
  AND workflow_id::text ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  AND workflow_id::uuid IN (SELECT id FROM public.workflow_definitions);

-- حذف ستون قدیمی و جایگزینی
ALTER TABLE public.cartable_items DROP COLUMN IF EXISTS workflow_id;
ALTER TABLE public.cartable_items RENAME COLUMN workflow_uuid TO workflow_id;

-- FK
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cartable_items_workflow_id_fkey'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cartable_items' AND column_name = 'workflow_id' AND data_type = 'uuid'
  ) THEN
    ALTER TABLE public.cartable_items
      ADD CONSTRAINT cartable_items_workflow_id_fkey
      FOREIGN KEY (workflow_id) REFERENCES public.workflow_definitions(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_cartable_items_workflow_id ON public.cartable_items(workflow_id) WHERE workflow_id IS NOT NULL;

-- ============================================================================
-- ۸) تابع publish_report_definition — انتشار یک نسخه خاص
-- ============================================================================
CREATE OR REPLACE FUNCTION public.publish_report_definition_version(p_definition_id uuid, p_version integer, p_published_by text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- بررسی وجود نسخه
  IF NOT EXISTS (
    SELECT 1 FROM public.report_definition_versions
    WHERE definition_id = p_definition_id AND version = p_version
  ) THEN
    RETURN false;
  END IF;

  -- unpublish همه نسخه‌های قبلی
  UPDATE public.report_definition_versions
  SET is_published = false, published_at = NULL, published_by = NULL
  WHERE definition_id = p_definition_id AND is_published = true;

  -- publish نسخه جدید
  UPDATE public.report_definition_versions
  SET is_published = true, published_at = now(), published_by = p_published_by
  WHERE definition_id = p_definition_id AND version = p_version;

  -- به‌روزرسانی report_definitions
  UPDATE public.report_definitions
  SET published_version = p_version, updated_at = now(), updated_by = p_published_by
  WHERE id = p_definition_id;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.publish_report_definition_version(uuid, integer, text) TO newray_app;

-- ============================================================================
-- ۹) تابع publish_process_form_version — انتشار یک نسخه خاص
-- ============================================================================
CREATE OR REPLACE FUNCTION public.publish_process_form_version(p_module_id uuid, p_version integer, p_published_by text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.process_form_versions
    WHERE module_id = p_module_id AND version = p_version
  ) THEN
    RETURN false;
  END IF;

  UPDATE public.process_form_versions
  SET is_published = false, published_at = NULL, published_by = NULL
  WHERE module_id = p_module_id AND is_published = true;

  UPDATE public.process_form_versions
  SET is_published = true, published_at = now(), published_by = p_published_by
  WHERE module_id = p_module_id AND version = p_version;

  UPDATE public.process_modules
  SET published_form_version = p_version, updated_at = now(), updated_by = p_published_by
  WHERE id = p_module_id;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.publish_process_form_version(uuid, integer, text) TO newray_app;

-- ============================================================================
-- ۱۰) تابع save_report_with_snapshot — ثبت رکورد با snapshot
-- ============================================================================
CREATE OR REPLACE FUNCTION public.save_report_with_snapshot(
  p_definition_id uuid,
  p_payload jsonb,
  p_tracking_code text DEFAULT NULL,
  p_report_date text DEFAULT NULL,
  p_created_by text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_record_id uuid;
  v_schema jsonb;
  v_version integer;
BEGIN
  -- دریافت published schema و version
  SELECT rdv.form_schema, rdv.version INTO v_schema, v_version
  FROM public.report_definition_versions rdv
  WHERE rdv.definition_id = p_definition_id AND rdv.is_published = true
  ORDER BY rdv.version DESC LIMIT 1;

  -- اگر نسخه published نیست، از report_definitions بگیر
  IF v_schema IS NULL THEN
    SELECT rd.form_schema, rd.version INTO v_schema, v_version
    FROM public.report_definitions rd
    WHERE rd.id = p_definition_id;
  END IF;

  -- ثبت رکورد با snapshot
  INSERT INTO public.report_records (
    definition_id, payload, tracking_code, report_date,
    schema_snapshot, definition_version, created_by
  )
  VALUES (
    p_definition_id, p_payload, p_tracking_code, p_report_date,
    v_schema, v_version, p_created_by
  )
  RETURNING id INTO v_record_id;

  RETURN v_record_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_report_with_snapshot(uuid, jsonb, text, text, text) TO newray_app;

-- ============================================================================
-- ۱۱) تابع get_published_report_schema — دریافت schema منتشرشده
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_published_report_schema(p_definition_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT rdv.form_schema
  FROM public.report_definition_versions rdv
  WHERE rdv.definition_id = p_definition_id AND rdv.is_published = true
  ORDER BY rdv.version DESC LIMIT 1
$$;

GRANT EXECUTE ON FUNCTION public.get_published_report_schema(uuid) TO newray_app;

-- ============================================================================
-- ۱۲) تابع get_published_form_schema — دریافت schema فرم فرآیند منتشرشده
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_published_form_schema(p_module_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT pfv.form_schema
  FROM public.process_form_versions pfv
  WHERE pfv.module_id = p_module_id AND pfv.is_published = true
  ORDER BY pfv.version DESC LIMIT 1
$$;

GRANT EXECUTE ON FUNCTION public.get_published_form_schema(uuid) TO newray_app;

-- ============================================================================
-- ۱۳) GIN index روی schema_snapshot برای جستجوی سریع
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_report_records_schema_snapshot_gin
  ON public.report_records USING GIN (schema_snapshot)
  WHERE schema_snapshot IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cartable_items_form_schema_snapshot_gin
  ON public.cartable_items USING GIN (form_schema_snapshot)
  WHERE form_schema_snapshot IS NOT NULL;

-- ============================================================================
-- ۱۴) RLS روی جداول جدید
-- ============================================================================
ALTER TABLE public.report_definition_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_definition_versions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.process_form_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.process_form_versions FORCE ROW LEVEL SECURITY;

-- همه می‌توانند نسخه‌های منتشرشده را بخوانند
CREATE POLICY rdv_read_published ON public.report_definition_versions
  FOR SELECT TO newray_app USING (is_published = true OR public.app_is_admin());

-- فقط admin می‌تواند نسخه جدید بسازد
CREATE POLICY rdv_write ON public.report_definition_versions
  FOR ALL TO newray_app
  USING (public.app_is_admin())
  WITH CHECK (public.app_is_admin());

-- همه می‌توانند نسخه‌های منتشرشده را بخوانند
CREATE POLICY pfv_read_published ON public.process_form_versions
  FOR SELECT TO newray_app USING (is_published = true OR public.app_is_admin());

-- فقط admin می‌تواند نسخه جدید بسازد
CREATE POLICY pfv_write ON public.process_form_versions
  FOR ALL TO newray_app
  USING (public.app_is_admin())
  WITH CHECK (public.app_is_admin());

COMMENT ON SCHEMA public IS 'Phase 1B: Dynamic engine DB — append-only versioning + schema snapshot';
