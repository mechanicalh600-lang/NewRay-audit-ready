-- کد رهگیری گزارشات: PREFIX + 3رقم سال + 2رقم ماه + 5رقم شمارنده
-- مثال: CR-4050400001

CREATE OR REPLACE FUNCTION public.get_next_report_tracking_code(
  prefix_input text,
  year_part integer,
  month_part integer
) RETURNS text
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  period_suffix text;
  pattern text;
  last_code text;
  next_seq integer;
BEGIN
  IF prefix_input IS NULL OR trim(prefix_input) = '' THEN
    RAISE EXCEPTION 'prefix_input is required';
  END IF;

  period_suffix :=
    lpad((abs(year_part) % 1000)::text, 3, '0') ||
    lpad(greatest(1, least(abs(month_part), 12))::text, 2, '0');
  pattern := prefix_input || period_suffix || '%';

  WITH all_codes AS (
    SELECT tracking_code FROM public.report_records WHERE tracking_code LIKE pattern
    UNION ALL
    SELECT tracking_code FROM public.control_room_reports WHERE tracking_code LIKE pattern
    UNION ALL
    SELECT tracking_code FROM public.shift_reports WHERE tracking_code LIKE pattern
    UNION ALL
    SELECT tracking_code FROM public.lab_reports WHERE tracking_code LIKE pattern
    UNION ALL
    SELECT tracking_code FROM public.scale_reports WHERE tracking_code LIKE pattern
    UNION ALL
    SELECT tracking_code FROM public.warehouse_reports WHERE tracking_code LIKE pattern
    UNION ALL
    SELECT tracking_code FROM public.hse_reports WHERE tracking_code LIKE pattern
    UNION ALL
    SELECT tracking_code FROM public.production_reports WHERE tracking_code LIKE pattern
    UNION ALL
    SELECT tracking_code FROM public.cartable_items WHERE tracking_code LIKE pattern
  )
  SELECT tracking_code INTO last_code
  FROM all_codes
  WHERE tracking_code IS NOT NULL AND tracking_code <> ''
  ORDER BY tracking_code DESC
  LIMIT 1;

  IF last_code IS NULL THEN
    next_seq := 1;
  ELSE
    BEGIN
      next_seq := to_number(right(last_code, 5), '99999') + 1;
    EXCEPTION WHEN OTHERS THEN
      next_seq := 1;
    END;
  END IF;

  IF next_seq > 99999 THEN
    RAISE EXCEPTION 'report tracking counter overflow for %', pattern;
  END IF;

  RETURN prefix_input || period_suffix || lpad(next_seq::text, 5, '0');
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_next_report_tracking_code(text, integer, integer)
  TO anon, authenticated, service_role;
