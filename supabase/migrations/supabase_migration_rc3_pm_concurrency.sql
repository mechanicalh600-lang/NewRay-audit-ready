-- ============================================================================
-- RC3-2: Concurrency Safety — FOR UPDATE SKIP LOCKED در PM Scheduler
-- ============================================================================
-- مشکل (طبق گزارش ChatGPT): اگر Cron دو بار همزمان اجرا شود،
-- هر دو قبل از UPDATE رکورد را می‌خوانند → Duplicate Work Order.
--
-- راهکار: SELECT ... FOR UPDATE SKIP LOCKED در یک transaction.
-- Cron B ردیف‌های قفل‌شده توسط Cron A را skip می‌کند.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.generate_pm_work_orders(
  p_created_by text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan RECORD;
  v_tracking_code text;
  v_wo_id uuid;
  v_count integer := 0;
  v_errors text[] := ARRAY[]::text[];
  v_today text;
  v_next_date text;
BEGIN
  v_today := to_char(now() AT TIME ZONE 'Asia/Tehran', 'YYYY-MM-DD');

  -- 🔒 RC3-2: FOR UPDATE SKIP LOCKED — جلوگیری از concurrent duplicate
  FOR v_plan IN
    SELECT id, title, equipment_id, frequency_type, frequency_value,
           next_run_date, description
    FROM public.pm_plans
    WHERE is_active = true
      AND next_run_date IS NOT NULL
      AND next_run_date <> ''
      AND next_run_date <= v_today
    FOR UPDATE SKIP LOCKED
  LOOP
    BEGIN
      -- تولید tracking code (atomic)
      v_tracking_code := public.get_next_tracking_code_safe('WO');

      -- ساخت دستور کار
      INSERT INTO public.work_orders (
        tracking_code, requester_id, requester_name,
        request_date, request_time,
        equipment_id, equipment_code, equipment_name,
        work_category, work_type, priority,
        failure_description, status, source_pm_plan_id
      )
      SELECT
        v_tracking_code,
        NULL,
        'سیستم خودکار PM',
        v_plan.next_run_date,
        to_char(now() AT TIME ZONE 'Asia/Tehran', 'HH24:MI'),
        v_plan.equipment_id,
        e.code, e.name,
        'PM', 'نگهداری پیشگیرانه', 'متوسط',
        'برنامه نگهداری پیشگیرانه: ' || COALESCE(v_plan.title, ''),
        'REQUEST',
        v_plan.id
      FROM public.equipment e
      WHERE e.id = v_plan.equipment_id
      RETURNING id INTO v_wo_id;

      -- به‌روزرسانی last_run_date
      UPDATE public.pm_plans
      SET last_run_date = v_plan.next_run_date
      WHERE id = v_plan.id;

      -- 🔧 R4 FIX: محاسبه next_run_date بعدی
      v_next_date := to_char(
        now() AT TIME ZONE 'Asia/Tehran' +
        CASE v_plan.frequency_type
          WHEN 'WEEKLY' THEN interval '7 days'
          WHEN 'MONTHLY' THEN interval '30 days'
          WHEN 'QUARTERLY' THEN interval '90 days'
          WHEN 'YEARLY' THEN interval '365 days'
          WHEN 'DAILY' THEN interval '1 day'
          ELSE interval '30 days'
        END * COALESCE(v_plan.frequency_value, 1),
        'YYYY-MM-DD'
      );

      UPDATE public.pm_plans
      SET next_run_date = v_next_date
      WHERE id = v_plan.id;

      v_count := v_count + 1;

    EXCEPTION WHEN OTHERS THEN
      v_errors := array_append(v_errors, format('Plan %s: %s', v_plan.id, SQLERRM));
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'generated_count', v_count,
    'errors', to_jsonb(v_errors)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.generate_pm_work_orders(text) TO newray_app;
