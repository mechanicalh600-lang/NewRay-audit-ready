-- ترتیب ستون‌های جدول per-user per-page
ALTER TABLE public.user_column_preferences
  ADD COLUMN IF NOT EXISTS column_order jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.user_column_preferences.column_order IS 'ترتیب نمایش ستون‌ها (آرایه sortKey)';
