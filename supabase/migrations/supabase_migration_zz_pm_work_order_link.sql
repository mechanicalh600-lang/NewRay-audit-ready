-- ============================================================================
-- اصلاح CMMS-1: افزودن source_pm_plan_id به work_orders
-- این ستون به PM Scheduler اجازه می‌دهد دستور کار واقعی بسازد و به برنامه PM لینک کند.
-- ============================================================================

ALTER TABLE public.work_orders ADD COLUMN IF NOT EXISTS source_pm_plan_id uuid;

-- FK به pm_plans (اگر وجود دارد)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'work_orders_source_pm_plan_id_fkey'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'pm_plans'
  ) THEN
    ALTER TABLE public.work_orders
      ADD CONSTRAINT work_orders_source_pm_plan_id_fkey
      FOREIGN KEY (source_pm_plan_id) REFERENCES public.pm_plans(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_work_orders_source_pm_plan
  ON public.work_orders(source_pm_plan_id)
  WHERE source_pm_plan_id IS NOT NULL;

COMMENT ON COLUMN public.work_orders.source_pm_plan_id IS 'اگر این دستور کار از یک برنامه نگهداری پیشگیرانه صادر شده باشد، به pm_plans.id اشاره می‌کند.';
