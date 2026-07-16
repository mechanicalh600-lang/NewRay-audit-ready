-- ============================================================================
-- فاز ۲B: بهبود Workflow Designer — UNIQUE constraint + versioning
-- ============================================================================

-- ۱) UNIQUE constraint روی workflow_definitions(process_module_slug, version)
-- مشکل: هیچ constraint ای وجود ندارد → ممکن است نسخه تکراری ساخته شود
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_workflow_def_slug_version'
  ) THEN
    ALTER TABLE public.workflow_definitions
      ADD CONSTRAINT uq_workflow_def_slug_version
      UNIQUE (process_module_slug, version);
  END IF;
END $$;

-- ۲) UNIQUE constraint روی workflow_definitions(process_module_slug, is_active)
-- مشکل: ممکن است چند workflow فعال برای یک ماژول وجود داشته باشد
-- فقط یک workflow می‌تواند فعال باشد
DO $$
BEGIN
  -- 🔧 FIX: بررسی در pg_indexes (نه pg_constraint) چون این یک INDEX است نه CONSTRAINT
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE indexname = 'uq_workflow_def_slug_active'
  ) THEN
    -- استفاده از partial unique index به‌جای constraint (چون is_active = false چندتایی مجاز است)
    CREATE UNIQUE INDEX uq_workflow_def_slug_active
      ON public.workflow_definitions(process_module_slug)
      WHERE is_active = true;
  END IF;
END $$;

COMMENT ON INDEX public.uq_workflow_def_slug_active IS 'هر ماژول فقط یک workflow فعال می‌تواند داشته باشد';

-- ۳) ایندکس روی workflow_definitions برای query سریع‌تر
CREATE INDEX IF NOT EXISTS idx_workflow_def_slug_version
  ON public.workflow_definitions(process_module_slug, version DESC);

-- ۴) UNIQUE constraint روی report_templates(template_key, version)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_report_templates_key_version'
  ) THEN
    ALTER TABLE public.report_templates
      ADD CONSTRAINT uq_report_templates_key_version
      UNIQUE (template_key, version);
  END IF;
END $$;

-- ۵) ایندکس روی report_templates برای query سریع‌تر
CREATE INDEX IF NOT EXISTS idx_report_templates_key_version
  ON public.report_templates(template_key, version DESC)
  WHERE template_key IS NOT NULL;
