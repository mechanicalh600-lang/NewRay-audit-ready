-- Materialized view برای KPI داشبورد (P2 — refresh دوره‌ای)

DROP MATERIALIZED VIEW IF EXISTS public.mv_dashboard_stats;

CREATE MATERIALIZED VIEW public.mv_dashboard_stats AS
SELECT
  1 AS singleton_id,
  (SELECT COUNT(*)::bigint FROM public.work_orders WHERE status <> 'FINISHED') AS open_work_orders,
  (SELECT COUNT(*)::bigint FROM public.part_requests WHERE status = 'PENDING') AS part_requests,
  (SELECT COUNT(*)::bigint FROM public.work_orders
    WHERE work_type = 'REPAIR' AND priority IN ('URGENT', 'CRITICAL') AND status <> 'FINISHED') AS emergency,
  (SELECT COUNT(*)::bigint FROM public.pm_plans WHERE is_active = true) AS active_pm_plans,
  (SELECT COUNT(*)::bigint FROM public.purchase_requests WHERE status = 'PENDING') AS pending_purchases,
  (SELECT COUNT(*)::bigint FROM public.work_permits WHERE status = 'PENDING') AS pending_permits,
  now() AS refreshed_at;

CREATE UNIQUE INDEX IF NOT EXISTS mv_dashboard_stats_singleton ON public.mv_dashboard_stats (singleton_id);

CREATE OR REPLACE FUNCTION public.refresh_dashboard_stats_mv()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_dashboard_stats;
EXCEPTION
  WHEN OTHERS THEN
    REFRESH MATERIALIZED VIEW public.mv_dashboard_stats;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_dashboard_stats(today_input text)
RETURNS json
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT json_build_object(
    'open_work_orders', mv.open_work_orders,
    'part_requests', mv.part_requests,
    'emergency', mv.emergency,
    'inspections', CASE
      WHEN coalesce(today_input, '') = '' THEN mv.active_pm_plans
      ELSE (SELECT COUNT(*)::bigint FROM public.pm_plans
            WHERE is_active = true AND next_run_date LIKE '%' || today_input || '%')
    END,
    'pending_purchases', mv.pending_purchases,
    'pending_permits', mv.pending_permits,
    'refreshed_at', mv.refreshed_at
  )
  FROM public.mv_dashboard_stats mv;
$$;

GRANT EXECUTE ON FUNCTION public.refresh_dashboard_stats_mv() TO newray_app;
GRANT SELECT ON public.mv_dashboard_stats TO newray_app;
