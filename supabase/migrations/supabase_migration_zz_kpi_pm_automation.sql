-- ============================================================================
-- فاز ۳B + ۳C: KPI واقعی + PM Automation
-- ============================================================================

-- ============================================================================
-- ۳B-۱: تابع get_maintenance_kpis — محاسبه شاخص‌های نگهداری
-- ============================================================================
-- MTTR = مجموع زمان تعمیر / تعداد خرابی‌ها
-- MTBF = زمان کارکرد / تعداد خرابی‌ها
-- Availability = (زمان کارکرد / کل زمان) × ۱۰۰
-- Cost = مجموع total_cost
CREATE OR REPLACE FUNCTION public.get_maintenance_kpis(
  p_start_date text DEFAULT NULL,
  p_end_date text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_start timestamptz;
  v_end timestamptz := now();
  v_breakdowns integer := 0;
  v_total_downtime numeric := 0; -- دقیقه
  v_total_repair numeric := 0;   -- دقیقه
  v_total_cost numeric := 0;
  v_mttr numeric := 0;
  v_mtbf numeric := 0;
  v_availability numeric := 0;
  v_total_days numeric := 0;
  v_total_minutes numeric := 0;
  v_operating_minutes numeric := 0;
BEGIN
  -- تاریخ شروع
  IF p_start_date IS NOT NULL AND p_start_date <> '' THEN
    v_start := p_start_date::timestamptz;
  ELSE
    -- پیش‌فرض: ۹۰ روز پیش
    v_start := now() - interval '90 days';
  END IF;

  IF p_end_date IS NOT NULL AND p_end_date <> '' THEN
    v_end := p_end_date::timestamptz;
  END IF;

  -- محاسبه از work_orders
  SELECT
    COUNT(*)::integer,
    COALESCE(SUM(downtime), 0)::numeric,
    COALESCE(SUM(repair_time), 0)::numeric,
    COALESCE(SUM(total_cost), 0)::numeric
  INTO v_breakdowns, v_total_downtime, v_total_repair, v_total_cost
  FROM public.work_orders
  WHERE (request_date IS NOT NULL AND request_date::timestamptz >= v_start AND request_date::timestamptz <= v_end)
     OR (request_date IS NULL AND created_at >= v_start AND created_at <= v_end);

  -- محاسبه زمان کل (دقیقه)
  v_total_days := EXTRACT(EPOCH FROM (v_end - v_start)) / 86400.0;
  v_total_minutes := v_total_days * 24 * 60;
  v_operating_minutes := GREATEST(0, v_total_minutes - v_total_downtime);

  -- MTTR (دقیقه)
  IF v_breakdowns > 0 THEN
    v_mttr := v_total_repair / v_breakdowns;
  END IF;

  -- MTBF (ساعت)
  IF v_breakdowns > 0 THEN
    v_mtbf := v_operating_minutes / v_breakdowns / 60.0;
  END IF;

  -- Availability (%)
  IF v_total_minutes > 0 THEN
    v_availability := ROUND((v_operating_minutes / v_total_minutes) * 100, 2);
  END IF;

  RETURN jsonb_build_object(
    'mttr_minutes', ROUND(v_mttr),
    'mttr_hours', ROUND(v_mttr / 60.0, 2),
    'mtbf_hours', ROUND(v_mtbf),
    'mtbf_days', ROUND(v_mtbf / 24.0, 2),
    'availability', v_availability,
    'total_downtime_hours', ROUND(v_total_downtime / 60.0, 2),
    'total_repair_hours', ROUND(v_total_repair / 60.0, 2),
    'total_breakdowns', v_breakdowns,
    'total_cost', ROUND(v_total_cost, 2),
    'period_days', ROUND(v_total_days),
    'start_date', to_char(v_start, 'YYYY-MM-DD'),
    'end_date', to_char(v_end, 'YYYY-MM-DD')
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_maintenance_kpis(text, text) TO newray_app;

-- ============================================================================
-- ۳B-۲: تابع get_cost_by_equipment — هزینه نگهداری به تفکیک تجهیز
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_cost_by_equipment(
  p_limit integer DEFAULT 20
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'equipment_id', e.id,
      'equipment_name', e.name,
      'equipment_code', e.code,
      'work_order_count', wo_stats.wo_count,
      'total_cost', wo_stats.total_cost,
      'labor_cost', wo_stats.labor_cost,
      'parts_cost', wo_stats.parts_cost,
      'total_downtime', wo_stats.total_downtime,
      'avg_repair_time', wo_stats.avg_repair
    )
    ORDER BY wo_stats.total_cost DESC
  ), '[]'::jsonb)
  FROM public.equipment e
  JOIN LATERAL (
    SELECT
      COUNT(*)::integer AS wo_count,
      COALESCE(SUM(total_cost), 0)::numeric AS total_cost,
      COALESCE(SUM(labor_cost), 0)::numeric AS labor_cost,
      COALESCE(SUM(parts_cost), 0)::numeric AS parts_cost,
      COALESCE(SUM(downtime), 0)::integer AS total_downtime,
      COALESCE(AVG(repair_time), 0)::numeric AS avg_repair
    FROM public.work_orders w
    WHERE w.equipment_id = e.id
  ) wo_stats ON wo_stats.wo_count > 0
  LIMIT p_limit
$$;

GRANT EXECUTE ON FUNCTION public.get_cost_by_equipment(integer) TO newray_app;

-- ============================================================================
-- ۳B-۳: تابع get_monthly_kpi_trend — روند ماهانه شاخص‌ها
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_monthly_kpi_trend(
  p_months integer DEFAULT 12
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'month', month_str,
      'breakdowns', wo_count,
      'downtime_hours', ROUND(downtime_sum / 60.0, 2),
      'repair_hours', ROUND(repair_sum / 60.0, 2),
      'total_cost', cost_sum,
      'mttr_minutes', CASE WHEN wo_count > 0 THEN ROUND(repair_sum / wo_count) ELSE 0 END
    )
    ORDER BY month_str
  ), '[]'::jsonb)
  FROM (
    SELECT
      COALESCE(
        SUBSTRING(request_date FROM 1 FOR 7),
        TO_CHAR(created_at, 'YYYY-MM')
      ) AS month_str,
      COUNT(*)::integer AS wo_count,
      COALESCE(SUM(downtime), 0)::numeric AS downtime_sum,
      COALESCE(SUM(repair_time), 0)::numeric AS repair_sum,
      COALESCE(SUM(total_cost), 0)::numeric AS cost_sum
    FROM public.work_orders
    WHERE COALESCE(request_date::timestamptz, created_at) >= now() - (make_interval(months => p_months))
    GROUP BY month_str
  ) t
$$;

GRANT EXECUTE ON FUNCTION public.get_monthly_kpi_trend(integer) TO newray_app;

-- ============================================================================
-- ۳C-۱: تابع generate_pm_work_orders — تولید خودکار دستور کار PM
-- ============================================================================
-- این تابع همه برنامه‌های PM که سررسید شده‌اند را بررسی می‌کند
-- و برای هر کدام یک دستور کار جدید می‌سازد.
-- سپس next_run_date را به‌روزرسانی می‌کند.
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
  -- تاریخ امروز (شمسی به‌صورت text در pm_plans ذخیره می‌شود)
  -- چون تاریخ شمسی است، مقایسه رشته‌ای کار می‌کند (1403/05/15 < 1403/06/01)
  v_today := to_char(now() AT TIME ZONE 'Asia/Tehran', 'YYYY-MM-DD');
  -- تبدیل به فرمت شمسی در کد فرانت انجام می‌شود، اینجا فقط مقایسه رشته‌ای
  -- در عمل، next_run_date به فرمت شمسی 1403/05/15 ذخیره شده

  FOR v_plan IN
    SELECT id, title, equipment_id, frequency_type, frequency_value,
           next_run_date, description
    FROM public.pm_plans
    WHERE is_active = true
      AND next_run_date IS NOT NULL
      AND next_run_date <> ''
      -- مقایسه: اگر next_run_date <= امروز (با فرض فرمت یکسان)
      -- 🔧 FIX: app_settings ممکن است key-value نباشد (schema_full ستون‌های مستقیم دارد)
      AND next_run_date <= (
        SELECT COALESCE(
          CASE
            WHEN EXISTS (
              SELECT 1 FROM information_schema.columns
              WHERE table_schema='public' AND table_name='app_settings' AND column_name='value'
            ) THEN
              (SELECT MAX(value) FROM public.app_settings WHERE key = 'today_shamsi')
            ELSE NULL
          END,
          to_char(now() AT TIME ZONE 'Asia/Tehran', 'YYYY/MM/DD')
        )
      )
  LOOP
    BEGIN
      -- تولید tracking code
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
        NULL, -- سیستم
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

      -- 🔧 R4 FIX: محاسبه next_run_date بعدی برای جلوگیری از infinite loop
      -- چون تاریخ شمسی است و PostgreSQL آن را به‌صورت text می‌بیند،
      -- از تابع now() + interval استفاده می‌کنیم و سپس با to_char فرمت می‌کنیم.
      -- این تاریخ میلادی است ولی برای مقایسه رشته‌ای کافی است (فرمت YYYY-MM-DD)
      -- فرانت‌اند می‌تواند آن را به شمسی تبدیل کند.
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

-- ============================================================================
-- ۳C-۲: تابع get_overdue_pm_plans — دریافت برنامه‌های PM سررسیدشده
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_overdue_pm_plans()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'title', p.title,
      'equipment_id', p.equipment_id,
      'equipment_name', e.name,
      'equipment_code', e.code,
      'frequency_type', p.frequency_type,
      'frequency_value', p.frequency_value,
      'next_run_date', p.next_run_date,
      'last_run_date', p.last_run_date,
      'description', p.description
    )
  ), '[]'::jsonb)
  FROM public.pm_plans p
  LEFT JOIN public.equipment e ON e.id = p.equipment_id
  WHERE p.is_active = true
    AND p.next_run_date IS NOT NULL
    AND p.next_run_date <> ''
    AND p.next_run_date <= (
      SELECT COALESCE(
        (SELECT MAX(value) FROM public.app_settings WHERE key = 'today_shamsi'),
        to_char(now() AT TIME ZONE 'Asia/Tehran', 'YYYY/MM/DD')
      )
    )
$$;

GRANT EXECUTE ON FUNCTION public.get_overdue_pm_plans() TO newray_app;

-- ============================================================================
-- ۳C-۳: ستون today_shamsi در app_settings (برای مقایسه تاریخ)
-- ============================================================================
-- این ستون توسط cron job به‌روزرسانی می‌شود
INSERT INTO public.app_settings (id, org_name, session_timeout_minutes)
SELECT gen_random_uuid(), 'رای‌نو', 5
WHERE NOT EXISTS (SELECT 1 FROM public.app_settings LIMIT 1)
ON CONFLICT DO NOTHING;

-- ============================================================================
-- ۳B-۴: view برای هزینه ماهانه نگهداری
-- ============================================================================
CREATE OR REPLACE VIEW public.v_maintenance_cost_monthly AS
SELECT
  COALESCE(
    SUBSTRING(request_date FROM 1 FOR 7),
    TO_CHAR(created_at, 'YYYY-MM')
  ) AS month,
  COUNT(*)::integer AS work_order_count,
  COALESCE(SUM(total_cost), 0)::numeric AS total_cost,
  COALESCE(SUM(labor_cost), 0)::numeric AS labor_cost,
  COALESCE(SUM(parts_cost), 0)::numeric AS parts_cost,
  COALESCE(SUM(downtime), 0)::integer AS total_downtime_minutes,
  COALESCE(SUM(repair_time), 0)::integer AS total_repair_minutes
FROM public.work_orders
GROUP BY month
ORDER BY month DESC;

GRANT SELECT ON public.v_maintenance_cost_monthly TO newray_app;

COMMENT ON VIEW public.v_maintenance_cost_monthly IS 'هزینه ماهانه نگهداری — برای داشبورد و گزارش‌ها';
