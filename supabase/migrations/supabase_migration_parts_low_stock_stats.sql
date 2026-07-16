-- صفحه‌بندی سمت‌سرور موجودی انبار:
-- ۱) ستون تولیدشدهٔ is_low_stock برای فیلتر سریع «زیر نقطه سفارش» روی دیتابیس
-- ۲) RPC آمار قطعات برای ویجت‌های هدر (بدون کشیدن کل ۵۰هزار رکورد به مرورگر)

ALTER TABLE public.parts
  ADD COLUMN IF NOT EXISTS is_low_stock boolean
  GENERATED ALWAYS AS (COALESCE(current_stock, 0) <= COALESCE(min_stock, 0)) STORED;

CREATE INDEX IF NOT EXISTS ix_parts_is_low_stock ON public.parts (is_low_stock);
CREATE INDEX IF NOT EXISTS ix_parts_code ON public.parts (code);

CREATE OR REPLACE FUNCTION public.get_parts_stats()
RETURNS json
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT json_build_object(
    'total', (SELECT COUNT(*) FROM public.parts),
    'low_stock_count', (SELECT COUNT(*) FROM public.parts WHERE COALESCE(current_stock, 0) <= COALESCE(min_stock, 0)),
    'total_value', (SELECT COALESCE(SUM(COALESCE(current_stock, 0) * COALESCE(unit_price, 0)), 0) FROM public.parts),
    'low_stock_names', (
      SELECT COALESCE(json_agg(name), '[]'::json)
      FROM (
        SELECT name FROM public.parts
        WHERE COALESCE(current_stock, 0) <= COALESCE(min_stock, 0)
        ORDER BY name LIMIT 6
      ) t
    )
  );
$$;

GRANT EXECUTE ON FUNCTION public.get_parts_stats() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_parts_stats() TO anon;
