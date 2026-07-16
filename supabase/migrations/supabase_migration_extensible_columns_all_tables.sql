-- ============================================================================
-- اصلاح: اضافه کردن ext_* و custom_fields به همه جداول entity
-- ============================================================================
-- مشکل: migration قبلی فقط ۹ جدول را پوشش می‌داد، ولی ۱۵ جدول entity وجود دارد.
-- این migration ext_* را به همه جداول processModules اضافه می‌کند.
-- ============================================================================

-- تابع اضافه کردن ستون‌های رزرو (موجود از قبل — اگر حذف شده باشد دوباره ساخته می‌شود)
CREATE OR REPLACE FUNCTION public._add_extensible_columns(p_table regclass)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  i int;
BEGIN
  EXECUTE format('ALTER TABLE %s ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT ''{}''::jsonb', p_table);
  FOR i IN 1..20 LOOP
    EXECUTE format('ALTER TABLE %s ADD COLUMN IF NOT EXISTS ext_text_%s text', p_table, lpad(i::text, 2, '0'));
  END LOOP;
  FOR i IN 1..10 LOOP
    EXECUTE format('ALTER TABLE %s ADD COLUMN IF NOT EXISTS ext_num_%s numeric', p_table, lpad(i::text, 2, '0'));
  END LOOP;
  FOR i IN 1..5 LOOP
    EXECUTE format('ALTER TABLE %s ADD COLUMN IF NOT EXISTS ext_date_%s timestamptz', p_table, lpad(i::text, 2, '0'));
  END LOOP;
  FOR i IN 1..5 LOOP
    EXECUTE format('ALTER TABLE %s ADD COLUMN IF NOT EXISTS ext_bool_%s boolean', p_table, lpad(i::text, 2, '0'));
  END LOOP;
END;
$$;

-- اضافه کردن ext_* به همه جداول entity که در processModules هستند
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    -- جداول موجود در migration قبلی
    'equipment', 'work_orders', 'personnel', 'parts', 'pm_plans',
    'maintenance_plans', 'inspections', 'projects', 'service_repair_requests',
    -- جداول جدید از processModules
    'factory_goods_exits', 'meeting_minutes', 'part_requests',
    'performance_evaluations', 'personnel_missions', 'personnel_skills',
    'purchase_requests', 'technical_documents', 'technical_suggestions',
    'training_courses', 'work_permits'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = t) THEN
      PERFORM public._add_extensible_columns(format('public.%I', t)::regclass);
      RAISE NOTICE 'extensible columns added to: %', t;
    END IF;
  END LOOP;
END $$;

-- حذف تابع (پس از استفاده)
DROP FUNCTION IF EXISTS public._add_extensible_columns(regclass);

-- جدول field_column_mappings (موجود از قبل، ولی اگر نباشد ساخته می‌شود)
CREATE TABLE IF NOT EXISTS public.field_column_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_table text NOT NULL,
  field_key text NOT NULL,
  column_name text NOT NULL,
  field_label text,
  field_type text DEFAULT 'text',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (entity_table, field_key)
);

CREATE INDEX IF NOT EXISTS ix_field_column_mappings_entity
  ON public.field_column_mappings(entity_table);

-- RLS برای field_column_mappings
ALTER TABLE public.field_column_mappings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS field_column_mappings_admin ON public.field_column_mappings;
CREATE POLICY field_column_mappings_admin ON public.field_column_mappings
  FOR ALL TO newray_app
  USING (public.app_current_user_is_admin())
  WITH CHECK (public.app_current_user_is_admin());

COMMENT ON TABLE public.field_column_mappings IS
  'نگاشت field.key در form_schema به ستون فیزیکی (مثلاً ext_text_03) + label نمایشی (دیکشنری)';
