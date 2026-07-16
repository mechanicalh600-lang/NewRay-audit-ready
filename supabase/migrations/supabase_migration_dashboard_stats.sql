-- تجمیع شمارنده‌های داشبورد در یک RPC (کاهش ۶ رفت‌وبرگشت شبکه به ۱)
-- برای ۲۰۰ کاربر همزمان، کاهش round-trip اثر محسوسی روی بار شبکه/سرور دارد.

CREATE OR REPLACE FUNCTION public.get_dashboard_stats(today_input text)
RETURNS json
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT json_build_object(
    'open_work_orders', (SELECT COUNT(*) FROM public.work_orders WHERE status <> 'FINISHED'),
    'part_requests',    (SELECT COUNT(*) FROM public.part_requests WHERE status = 'PENDING'),
    'emergency',        (SELECT COUNT(*) FROM public.work_orders
                          WHERE work_type = 'REPAIR'
                            AND priority IN ('URGENT', 'CRITICAL')
                            AND status <> 'FINISHED'),
    'inspections',      (SELECT COUNT(*) FROM public.pm_plans
                          WHERE today_input <> '' AND next_run_date LIKE '%' || today_input || '%'),
    'pending_purchases',(SELECT COUNT(*) FROM public.purchase_requests WHERE status = 'PENDING'),
    'pending_permits',  (SELECT COUNT(*) FROM public.work_permits WHERE status = 'PENDING')
  );
$$;

GRANT EXECUTE ON FUNCTION public.get_dashboard_stats(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_stats(text) TO anon;
