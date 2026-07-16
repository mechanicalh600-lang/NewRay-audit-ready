-- سیاست‌های RLS گزارش باسکول (مشابه گزارش انبار)
DROP POLICY IF EXISTS scale_reports_insert_open ON public.scale_reports;
CREATE POLICY scale_reports_insert_open ON public.scale_reports
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS scale_reports_select_open ON public.scale_reports;
CREATE POLICY scale_reports_select_open ON public.scale_reports
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS scale_reports_update_open ON public.scale_reports;
CREATE POLICY scale_reports_update_open ON public.scale_reports
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
