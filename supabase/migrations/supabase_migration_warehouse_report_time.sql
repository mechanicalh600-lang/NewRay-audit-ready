-- فیلد ساعت در گزارش انبار
ALTER TABLE public.warehouse_reports
  ADD COLUMN IF NOT EXISTS report_time text;
