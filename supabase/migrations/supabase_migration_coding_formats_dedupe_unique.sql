-- حذف تکراری‌های coding_formats + یکتایی پیشوند و عنوان
-- 🔒 FIX: بازنویسی ساده و مقاوم — بدون CROSS JOIN

-- ۱) حذف ردیف‌های کاملاً یکسان
DELETE FROM public.coding_formats a
USING public.coding_formats b
WHERE a.id > b.id
  AND upper(trim(a.prefix_value)) = upper(trim(b.prefix_value))
  AND trim(a.label) = trim(b.label)
  AND coalesce(a.linked_to, '') = coalesce(b.linked_to, '');

-- ۲) یکتایی پیشوند (case-insensitive) — نگه داشتن قدیمی‌ترین ردیف
DELETE FROM public.coding_formats
WHERE id IN (
  SELECT id FROM (
    SELECT id,
      row_number() OVER (
        PARTITION BY upper(trim(prefix_value))
        ORDER BY sort_order NULLS LAST, created_at NULLS LAST, id
      ) AS rn
    FROM public.coding_formats
  ) t WHERE rn > 1
);

-- ۳) یکتایی عنوان (trim) — نگه داشتن قدیمی‌ترین ردیف
DELETE FROM public.coding_formats
WHERE id IN (
  SELECT id FROM (
    SELECT id,
      row_number() OVER (
        PARTITION BY trim(label)
        ORDER BY sort_order NULLS LAST, created_at NULLS LAST, id
      ) AS rn
    FROM public.coding_formats
  ) t WHERE rn > 1
);

-- ۴) ورود/خروج انبار — بدون اتصال مسیر (پیشوند مستقل)
UPDATE public.coding_formats
SET linked_to = NULL
WHERE upper(trim(prefix_value)) IN ('W-IN', 'W-OUT');

-- ۵) یک مسیر منو → یک فرمت — نگه داشتن قدیمی‌ترین
DELETE FROM public.coding_formats
WHERE id IN (
  SELECT id FROM (
    SELECT id,
      row_number() OVER (
        PARTITION BY linked_to
        ORDER BY sort_order NULLS LAST, created_at NULLS LAST, id
      ) AS rn
    FROM public.coding_formats
    WHERE linked_to IS NOT NULL AND trim(linked_to) <> ''
  ) t WHERE rn > 1
);

-- ۶) محدودیت‌های یکتا — فقط اگر تکراری باقی نمانده باشد
-- ابتدا بررسی می‌کنیم که تکراری نیست
DO $$
BEGIN
  -- بررسی تکراری prefix
  IF EXISTS (
    SELECT 1 FROM (
      SELECT upper(trim(prefix_value)) AS up, COUNT(*) AS c
      FROM public.coding_formats
      GROUP BY upper(trim(prefix_value))
      HAVING COUNT(*) > 1
    ) t LIMIT 1
  ) THEN
    RAISE EXCEPTION 'هنوز prefix تکراری وجود دارد — نمی‌توان unique index ساخت';
  END IF;

  -- بررسی تکراری label
  IF EXISTS (
    SELECT 1 FROM (
      SELECT trim(label) AS lbl, COUNT(*) AS c
      FROM public.coding_formats
      GROUP BY trim(label)
      HAVING COUNT(*) > 1
    ) t LIMIT 1
  ) THEN
    RAISE EXCEPTION 'هنوز label تکراری وجود دارد — نمی‌توان unique index ساخت';
  END IF;
END $$;

-- ایجاد unique index‌ها (اگر تکراری نیست)
DROP INDEX IF EXISTS public.uq_coding_formats_prefix_ci;
CREATE UNIQUE INDEX IF NOT EXISTS uq_coding_formats_prefix_ci
  ON public.coding_formats (upper(trim(prefix_value)));

DROP INDEX IF EXISTS public.uq_coding_formats_label_trim;
CREATE UNIQUE INDEX IF NOT EXISTS uq_coding_formats_label_trim
  ON public.coding_formats (trim(label));

DROP INDEX IF EXISTS public.uq_coding_formats_linked_to;
CREATE UNIQUE INDEX IF NOT EXISTS uq_coding_formats_linked_to
  ON public.coding_formats (linked_to)
  WHERE linked_to IS NOT NULL AND trim(linked_to) <> '';

COMMENT ON INDEX public.uq_coding_formats_prefix_ci IS 'پیشوند کد یکتا (بدون حساسیت به حروف)';
COMMENT ON INDEX public.uq_coding_formats_label_trim IS 'عنوان فارسی یکتا';

-- ۷) افزودن W-IN و W-OUT اگر وجود ندارند
INSERT INTO public.coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'W-IN', 'ورود انبار', NULL, 9
WHERE NOT EXISTS (SELECT 1 FROM public.coding_formats WHERE upper(trim(prefix_value)) = 'W-IN')
ON CONFLICT DO NOTHING;

INSERT INTO public.coding_formats (prefix_value, label, linked_to, sort_order)
SELECT 'W-OUT', 'خروج انبار', NULL, 10
WHERE NOT EXISTS (SELECT 1 FROM public.coding_formats WHERE upper(trim(prefix_value)) = 'W-OUT')
ON CONFLICT DO NOTHING;
