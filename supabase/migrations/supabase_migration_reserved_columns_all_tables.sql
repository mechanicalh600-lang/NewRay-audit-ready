-- ستون‌های رزرو توسعه: 30 ستون متنی خالی (ext_text_01 … ext_text_30) روی همهٔ جداول public
-- + custom_fields (jsonb) برای فیلدهای ad-hoc
-- Idempotent — ADD COLUMN IF NOT EXISTS

CREATE OR REPLACE FUNCTION public.add_reserved_columns(p_table regclass)
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  i int;
BEGIN
  FOR i IN 1..30 LOOP
    EXECUTE format(
      'ALTER TABLE %s ADD COLUMN IF NOT EXISTS ext_text_%s text',
      p_table,
      lpad(i::text, 2, '0')
    );
  END LOOP;

  EXECUTE format(
    'ALTER TABLE %s ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT ''{}''::jsonb',
    p_table
  );

  EXECUTE format(
    'COMMENT ON COLUMN %s.ext_text_01 IS ''ستون رزرو توسعه (۱ از ۳۰) — ext_text_01 … ext_text_30''',
    p_table
  );
  EXECUTE format(
    'COMMENT ON COLUMN %s.custom_fields IS ''فیلدهای داینامیک ad-hoc (کلید/مقدار JSON)''',
    p_table
  );
END;
$$;

DO $$
DECLARE
  r record;
  n int := 0;
BEGIN
  FOR r IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename
  LOOP
    PERFORM public.add_reserved_columns(format('public.%I', r.tablename)::regclass);
    n := n + 1;
  END LOOP;
  RAISE NOTICE 'reserved columns applied to % tables', n;
END;
$$;

-- نگه‌داشتن تابع برای جداول آینده
COMMENT ON FUNCTION public.add_reserved_columns(regclass) IS
  'افزودن 30 ستون ext_text و custom_fields به یک جدول';

GRANT EXECUTE ON FUNCTION public.add_reserved_columns(regclass) TO postgres;
