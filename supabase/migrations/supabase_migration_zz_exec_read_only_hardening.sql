-- ============================================================================
-- اصلاح امنیتی: exec_read_only_query — جلوگیری از نشت داده حساس و DoS
-- این migration تابع exec_read_only_query را سخت‌گیرانه‌تر می‌کند:
--   ۱) blocklist جداول/ستون‌های حساس (case-insensitive با ~*)
--   ۲) statement_timeout برای جلوگیری از DoS
--   ۳) فقط SELECT (نه CTE با INSERT/UPDATE/DELETE)
--   ۴) LIMIT اجباری
-- ============================================================================

DROP FUNCTION IF EXISTS public.exec_read_only_query(text);

CREATE OR REPLACE FUNCTION public.exec_read_only_query(query_text text)
RETURNS setof json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  q text;
  limited text;
  q_lower text;
BEGIN
  q := trim(query_text);
  IF q = '' THEN
    RAISE EXCEPTION 'کوئری خالی است.';
  END IF;

  -- 🔒 FIX C3: lowercase کردن کل کوئری برای بررسی case-insensitive
  q_lower := lower(q);

  -- فقط SELECT مجاز است (نه WITH ... INSERT/UPDATE/DELETE)
  IF left(q_lower, 6) <> 'select' AND left(q_lower, 4) <> 'with' THEN
    RAISE EXCEPTION 'فقط کوئری SELECT مجاز است.';
  END IF;

  -- جلوگیری از DML/DDL در CTE (case-insensitive)
  IF q_lower ~ '(insert[[:space:]]+into|update[[:space:]]+|delete[[:space:]]+from|delete[[:space:]]+$|drop[[:space:]]+|create[[:space:]]+|alter[[:space:]]+|truncate[[:space:]]+|grant[[:space:]]+|revoke[[:space:]]+)' THEN
    RAISE EXCEPTION 'دستورات DML/DDL مجاز نیستند.';
  END IF;

  -- 🔒 FIX C3: blocklist با pattern lowercase و q_lower (هر دو lowercase)
  -- این از باگ قبلی جلوگیری می‌کند که q_upper با pattern lowercase مقایسه می‌شد.
  IF q_lower ~ '(password_hash|app_users\.password|pg_shadow|pg_authid|pg_user|pg_catalog\.pg_|session_token|secret|api_key|jwt|\.password\b)' THEN
    RAISE EXCEPTION 'دسترسی به این داده محدود شده است.';
  END IF;

  -- حذف ; انتهایی
  IF q ~ ';\s*$' THEN
    q := regexp_replace(q, ';\s*$', '');
  END IF;

  -- LIMIT اجباری (اگر کاربر LIMIT نگذاشته، ۵۰۰ اضافه می‌کنیم)
  IF q_lower !~ 'limit[[:space:]]' THEN
    limited := q || ' LIMIT 500';
  ELSE
    limited := q;
  END IF;

  -- timeout برای جلوگیری از DoS
  PERFORM set_config('statement_timeout', '10000', false); -- ۱۰ ثانیه

  RETURN QUERY EXECUTE 'SELECT row_to_json(t) FROM (' || limited || ') AS t';
END;
$$;

-- فقط newray_app بتواند اجرا کند (نه anon)
REVOKE EXECUTE ON FUNCTION public.exec_read_only_query(text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.exec_read_only_query(text) TO newray_app;

COMMENT ON FUNCTION public.exec_read_only_query IS 'اجرای SELECT فقط-خواندنی با blocklist امنیتی (case-insensitive) و timeout. فقط newray_app.';
