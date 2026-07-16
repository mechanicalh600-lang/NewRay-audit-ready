-- نهایی‌سازی schema بازرسی فنی — یکپارچه با اطلاعات پایه رای‌نو
-- داده CheckList تستی بود؛ این migration فقط ساختار و FK را تکمیل می‌کند.

-- ─── تقویت جدول تراکنش inspections ───
ALTER TABLE public.inspections
  ADD COLUMN IF NOT EXISTS equipment_uuid uuid REFERENCES public.equipment(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS activity_card_id uuid REFERENCES public.activity_cards(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS maintenance_plan_id uuid REFERENCES public.maintenance_plans(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.inspections.equipment_id IS
  'کد تجهیز (equipment.code) — برای سازگاری با QR و گزارش‌ها';
COMMENT ON COLUMN public.inspections.equipment_uuid IS
  'ارجاع UUID به equipment — یکپارچگی referential';
COMMENT ON COLUMN public.inspections.activity_card_id IS
  'کارت فعالیت اجراشده در این بازرسی';
COMMENT ON COLUMN public.inspections.maintenance_plan_id IS
  'پلن نت مرتبط (در صورت اجرا از maintenance_plans)';

CREATE INDEX IF NOT EXISTS ix_inspections_equipment_uuid
  ON public.inspections(equipment_uuid);
CREATE INDEX IF NOT EXISTS ix_inspections_activity_card_id
  ON public.inspections(activity_card_id);
CREATE INDEX IF NOT EXISTS ix_inspections_maintenance_plan_id
  ON public.inspections(maintenance_plan_id);

-- ─── تقویت نتایج چک‌لیست ───
ALTER TABLE public.checklist_results
  ADD COLUMN IF NOT EXISTS checklist_item_id uuid REFERENCES public.checklist_items(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS sort_order integer;

COMMENT ON COLUMN public.checklist_results.checklist_item_id IS
  'ارجاع به آیتم master در checklist_items (اختیاری)';
COMMENT ON COLUMN public.checklist_results.task IS
  'متن آیتم در لحظه ثبت (denormalized از checklist_items.description)';

CREATE INDEX IF NOT EXISTS ix_checklist_results_checklist_item_id
  ON public.checklist_results(checklist_item_id);

-- ─── یکتایی منطقی پلن: هر تجهیز + کارت فعالیت یک بار ───
CREATE UNIQUE INDEX IF NOT EXISTS ux_maintenance_plans_equipment_activity
  ON public.maintenance_plans(equipment_id, activity_card_id)
  WHERE activity_card_id IS NOT NULL;

-- ─── backfill equipment_uuid از کد تجهیز (در صورت وجود رکورد) ───
UPDATE public.inspections i
SET equipment_uuid = e.id
FROM public.equipment e
WHERE i.equipment_uuid IS NULL
  AND i.equipment_id = e.code;

-- ─── حذف جداول legacy ماژول مستقل CheckList (جایگزین: جداول اطلاعات پایه رای‌نو) ───
-- defined_users      → app_users + personnel
-- defined_assets     → equipment
-- job_cards          → activity_cards
-- defined_checklist_items → checklist_items
-- asset_schedules    → maintenance_plans (+ activity_card_id)
-- user_logs          → system_logs (لاگین رای‌نو)
-- inspection_settings → app_settings

DROP TABLE IF EXISTS public.defined_checklist_items CASCADE;
DROP TABLE IF EXISTS public.asset_schedules CASCADE;
DROP TABLE IF EXISTS public.inspection_items CASCADE;
DROP TABLE IF EXISTS public.user_logs CASCADE;
DROP TABLE IF EXISTS public.inspection_settings CASCADE;
DROP TABLE IF EXISTS public.defined_assets CASCADE;
DROP TABLE IF EXISTS public.job_cards CASCADE;
DROP TABLE IF EXISTS public.defined_users CASCADE;
