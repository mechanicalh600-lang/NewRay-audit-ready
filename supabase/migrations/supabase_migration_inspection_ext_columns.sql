-- ext columns برای inspections (پس از ایجاد جدول ماژول بازرسی)

DO $$
DECLARE i int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'inspections') THEN
    RETURN;
  END IF;
  ALTER TABLE public.inspections ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb;
  FOR i IN 1..20 LOOP
    EXECUTE format('ALTER TABLE public.inspections ADD COLUMN IF NOT EXISTS ext_text_%s text', lpad(i::text, 2, '0'));
  END LOOP;
  FOR i IN 1..10 LOOP
    EXECUTE format('ALTER TABLE public.inspections ADD COLUMN IF NOT EXISTS ext_num_%s numeric', lpad(i::text, 2, '0'));
  END LOOP;
  FOR i IN 1..5 LOOP
    EXECUTE format('ALTER TABLE public.inspections ADD COLUMN IF NOT EXISTS ext_date_%s timestamptz', lpad(i::text, 2, '0'));
  END LOOP;
  FOR i IN 1..5 LOOP
    EXECUTE format('ALTER TABLE public.inspections ADD COLUMN IF NOT EXISTS ext_bool_%s boolean', lpad(i::text, 2, '0'));
  END LOOP;
END $$;
