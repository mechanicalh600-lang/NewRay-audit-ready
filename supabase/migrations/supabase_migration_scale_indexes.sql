-- ایندکس‌های مقیاس تولید — ۵۰k تجهیز، جستجوی سریع، گزارش‌گیری

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- جستجوی ilike روی کد/نام تجهیز
CREATE INDEX IF NOT EXISTS ix_equipment_code_trgm
  ON public.equipment USING gin (code gin_trgm_ops);
CREATE INDEX IF NOT EXISTS ix_equipment_name_trgm
  ON public.equipment USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS ix_equipment_name_lower
  ON public.equipment (lower(name));

-- قطعات
CREATE INDEX IF NOT EXISTS ix_parts_code_trgm
  ON public.parts USING gin (code gin_trgm_ops);
CREATE INDEX IF NOT EXISTS ix_parts_name_trgm
  ON public.parts USING gin (name gin_trgm_ops);

-- پرسنل
CREATE INDEX IF NOT EXISTS ix_personnel_code_trgm
  ON public.personnel USING gin (personnel_code gin_trgm_ops);
CREATE INDEX IF NOT EXISTS ix_personnel_full_name_trgm
  ON public.personnel USING gin (full_name gin_trgm_ops);

-- jsonb custom_fields (فیلتر آینده)
CREATE INDEX IF NOT EXISTS ix_equipment_custom_fields_gin
  ON public.equipment USING gin (custom_fields jsonb_path_ops)
  WHERE custom_fields IS NOT NULL AND custom_fields <> '{}'::jsonb;

CREATE INDEX IF NOT EXISTS ix_work_orders_custom_fields_gin
  ON public.work_orders USING gin (custom_fields jsonb_path_ops)
  WHERE custom_fields IS NOT NULL AND custom_fields <> '{}'::jsonb;

-- بازرسی: جستجو بر اساس تجهیز (کد متنی)
CREATE INDEX IF NOT EXISTS ix_inspections_equipment_id_trgm
  ON public.inspections USING gin (equipment_id gin_trgm_ops);

ANALYZE public.equipment;
ANALYZE public.parts;
ANALYZE public.personnel;
ANALYZE public.work_orders;
