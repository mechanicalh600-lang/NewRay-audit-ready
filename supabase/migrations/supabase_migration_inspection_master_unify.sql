-- یکپارچه‌سازی پلن نت با کارت فعالیت (جایگزین asset_schedules ماژول CheckList)

ALTER TABLE public.maintenance_plans
  ADD COLUMN IF NOT EXISTS activity_card_id uuid REFERENCES public.activity_cards(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS ix_maintenance_plans_activity_card_id
  ON public.maintenance_plans(activity_card_id);

COMMENT ON COLUMN public.maintenance_plans.activity_card_id IS
  'کارت فعالیت مرتبط با این پلن — برای ماژول بازرسی فنی';
