-- RLS per-user برای نقش API (newray_app) — با set_config در local-api-server
-- 🔒 FIX: تطبیق با نوع واقعی ستون‌ها (بر اساس خروجی دیتابیس واقعی)
--   personal_notes.user_id = uuid
--   user_column_preferences.user_id = uuid
--   cartable_item_reads.user_id = uuid
--   messages.sender_id/receiver_id = text

-- تابع app_current_user_id (uuid)
CREATE OR REPLACE FUNCTION public.app_current_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT NULLIF(trim(current_setting('app.user_id', true)), '')::uuid;
$$;

-- تابع app_current_user_id_text (text)
CREATE OR REPLACE FUNCTION public.app_current_user_id_text()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT NULLIF(trim(current_setting('app.user_id', true)), '');
$$;

-- تابع app_current_role (text)
CREATE OR REPLACE FUNCTION public.app_current_role()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT NULLIF(trim(current_setting('app.role', true)), '');
$$;

-- تابع app_is_admin (boolean) — شامل 'مدیر سیستم'
CREATE OR REPLACE FUNCTION public.app_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT lower(coalesce(public.app_current_role(), '')) IN (
    'admin', 'super admin', 'administrator', 'مدیر سیستم'
  );
$$;

GRANT EXECUTE ON FUNCTION public.app_current_user_id() TO newray_app;
GRANT EXECUTE ON FUNCTION public.app_current_user_id_text() TO newray_app;
GRANT EXECUTE ON FUNCTION public.app_current_role() TO newray_app;
GRANT EXECUTE ON FUNCTION public.app_is_admin() TO newray_app;

-- حذف policy باز روی جداول حساس
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'personal_notes', 'messages', 'user_column_preferences', 'cartable_item_reads'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('DROP POLICY IF EXISTS newray_app_all ON public.%I', t);
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    END IF;
  END LOOP;
END $$;

-- personal_notes: user_id uuid → استفاده از app_current_user_id()
DROP POLICY IF EXISTS personal_notes_owner ON public.personal_notes;
CREATE POLICY personal_notes_owner ON public.personal_notes
  FOR ALL TO newray_app
  USING (public.app_is_admin() OR user_id = public.app_current_user_id())
  WITH CHECK (public.app_is_admin() OR user_id = public.app_current_user_id());

-- messages: sender_id/receiver_id text → استفاده از app_current_user_id_text()
DROP POLICY IF EXISTS messages_participant ON public.messages;
CREATE POLICY messages_participant ON public.messages
  FOR ALL TO newray_app
  USING (
    public.app_is_admin()
    OR sender_id::text = public.app_current_user_id_text()
    OR receiver_id::text = public.app_current_user_id_text()
  )
  WITH CHECK (
    public.app_is_admin()
    OR sender_id::text = public.app_current_user_id_text()
  );

-- user_column_preferences: user_id uuid
DROP POLICY IF EXISTS user_column_prefs_owner ON public.user_column_preferences;
CREATE POLICY user_column_prefs_owner ON public.user_column_preferences
  FOR ALL TO newray_app
  USING (public.app_is_admin() OR user_id = public.app_current_user_id())
  WITH CHECK (public.app_is_admin() OR user_id = public.app_current_user_id());

-- cartable_item_reads: user_id uuid
DROP POLICY IF EXISTS cartable_reads_owner ON public.cartable_item_reads;
CREATE POLICY cartable_reads_owner ON public.cartable_item_reads
  FOR ALL TO newray_app
  USING (public.app_is_admin() OR user_id = public.app_current_user_id())
  WITH CHECK (public.app_is_admin() OR user_id = public.app_current_user_id());
