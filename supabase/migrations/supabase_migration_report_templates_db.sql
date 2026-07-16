-- =====================================================================
-- انتقال قالب‌های چاپ گزارش از localStorage مرورگر به دیتابیس
-- تا روی شبکهٔ کارخانه برای همهٔ کاربران به اشتراک گذاشته شوند.
-- جدول report_templates از قبل وجود دارد ولی استفاده نمی‌شد؛ اینجا کامل می‌شود.
-- =====================================================================

ALTER TABLE public.report_templates
  ADD COLUMN IF NOT EXISTS template_key text,
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS body jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS created_by text,
  ADD COLUMN IF NOT EXISTS created_by_username text;

-- اطمینان از وجود ستون‌های پایه (در صورت جدول قدیمی‌تر)
ALTER TABLE public.report_templates
  ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

-- شناسهٔ یکتای منطقی قالب (همان id رشته‌ای که برنامه می‌سازد، مثل shiftreport-1719...)
-- ایندکس کامل (نه partial) تا با upsert onConflict سازگار باشد؛ مقادیر NULL متعدد مجازند.
DROP INDEX IF EXISTS public.ux_report_templates_template_key;
CREATE UNIQUE INDEX IF NOT EXISTS ux_report_templates_template_key
  ON public.report_templates(template_key);

CREATE INDEX IF NOT EXISTS ix_report_templates_module
  ON public.report_templates(target_module);

CREATE INDEX IF NOT EXISTS ix_report_templates_module_active
  ON public.report_templates(target_module, is_active);

-- تریگر به‌روزرسانی updated_at (هماهنگ با سایر جداول)
DROP TRIGGER IF EXISTS trg_report_templates_updated_at ON public.report_templates;
CREATE TRIGGER trg_report_templates_updated_at
  BEFORE UPDATE ON public.report_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_generic_updated_at();

-- دسترسی نقش‌ها (هماهنگ با سایر جداول برنامه)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.report_templates TO anon, authenticated;
