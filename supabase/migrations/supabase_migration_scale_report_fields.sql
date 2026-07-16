-- فیلدهای ساعت و نام ثبت‌کننده در گزارش باسکول
ALTER TABLE public.scale_reports
  ADD COLUMN IF NOT EXISTS report_time text,
  ADD COLUMN IF NOT EXISTS operator_name text;
