-- ستون‌های توسعه‌پذیر برای بومی‌سازی فرم‌ها بدون تغییر schema
-- ادمین در طراحی فرم می‌تواند field.key را ext_text_01 و ... قرار دهد
-- custom_fields برای فیلدهای ad-hoc با نام دلخواه (jsonb)

CREATE OR REPLACE FUNCTION public._add_extensible_columns(p_table regclass)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  t text := p_table::text;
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
  EXECUTE format('COMMENT ON COLUMN %s.custom_fields IS ''فیلدهای داینامیک ad-hoc (کلید/مقدار)''', p_table);
END;
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'equipment', 'work_orders', 'personnel', 'parts', 'pm_plans',
    'maintenance_plans', 'inspections', 'projects', 'service_repair_requests'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = t) THEN
      PERFORM public._add_extensible_columns(format('public.%I', t)::regclass);
    END IF;
  END LOOP;
END $$;

-- نگاشت متادیتای فیلدهای داینامیک (ادمین → ستون فیزیکی)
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

COMMENT ON TABLE public.field_column_mappings IS
  'نگاشت field.key در form_schema به ستون فیزیکی (مثلاً ext_text_03)';

DROP FUNCTION IF EXISTS public._add_extensible_columns(regclass);
