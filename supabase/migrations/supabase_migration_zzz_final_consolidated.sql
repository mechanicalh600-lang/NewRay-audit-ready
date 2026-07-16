-- ============================================================================
-- migration نهایی — حل ریشه‌ای همه تضادهای توابع و policy‌ها
-- این migration در آخر اجرا می‌شود و همه تضادها را حل می‌کند.
-- ============================================================================

-- ============================================================================
-- ۱) حذف و بازسازی توابع app_current_* (برای حل تضاد return type)
-- ============================================================================

-- حذف توابع قدیمی (اگر وجود دارند)
-- 🔒 FIX: استفاده از CASCADE برای حذف policy‌های وابسته
-- policy‌ها بعداً در همین migration بازسازی می‌شوند.
DROP FUNCTION IF EXISTS public.app_current_user_id() CASCADE;
DROP FUNCTION IF EXISTS public.app_current_user_id_text() CASCADE;
DROP FUNCTION IF EXISTS public.app_current_role() CASCADE;
DROP FUNCTION IF EXISTS public.app_current_user_is_admin() CASCADE;
DROP FUNCTION IF EXISTS public.app_is_admin() CASCADE;

-- بازسازی توابع با signature صحیح
CREATE OR REPLACE FUNCTION public.app_current_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT NULLIF(trim(current_setting('app.user_id', true)), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.app_current_user_id_text()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT NULLIF(trim(current_setting('app.user_id', true)), '');
$$;

CREATE OR REPLACE FUNCTION public.app_current_role()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT NULLIF(trim(current_setting('app.role', true)), '');
$$;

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

-- alias برای سازگاری با کدهای قدیمی
CREATE OR REPLACE FUNCTION public.app_current_user_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT public.app_is_admin();
$$;

GRANT EXECUTE ON FUNCTION public.app_current_user_id() TO newray_app;
GRANT EXECUTE ON FUNCTION public.app_current_user_id_text() TO newray_app;
GRANT EXECUTE ON FUNCTION public.app_current_role() TO newray_app;
GRANT EXECUTE ON FUNCTION public.app_is_admin() TO newray_app;
GRANT EXECUTE ON FUNCTION public.app_current_user_is_admin() TO newray_app;

-- ============================================================================
-- ۲) FORCE ROW LEVEL SECURITY روی همه جداول
-- ============================================================================
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT c.relname AS tablename
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND c.relrowsecurity
      AND NOT c.relforcerowsecurity
  LOOP
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

-- ============================================================================
-- ۳) فعال‌سازی RLS روی جداول غیرفعال
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'group_permissions') THEN
    ALTER TABLE public.group_permissions ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.group_permissions FORCE ROW LEVEL SECURITY;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'permission_definitions') THEN
    ALTER TABLE public.permission_definitions ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.permission_definitions FORCE ROW LEVEL SECURITY;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_permission_overrides') THEN
    ALTER TABLE public.user_permission_overrides ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.user_permission_overrides FORCE ROW LEVEL SECURITY;
  END IF;
END $$;

-- ============================================================================
-- ۴) بازسازی policy‌های per-user (با drop + create)
-- ============================================================================

-- personal_notes (user_id uuid)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'personal_notes') THEN
    DROP POLICY IF EXISTS newray_app_all ON public.personal_notes;
    DROP POLICY IF EXISTS notes_anon_all ON public.personal_notes;
    DROP POLICY IF EXISTS personal_notes_owner ON public.personal_notes;
    DROP POLICY IF EXISTS notes_owner_read ON public.personal_notes;
    DROP POLICY IF EXISTS notes_owner_insert ON public.personal_notes;
    DROP POLICY IF EXISTS notes_owner_update ON public.personal_notes;
    DROP POLICY IF EXISTS notes_owner_delete ON public.personal_notes;

    CREATE POLICY notes_owner_read ON public.personal_notes
      FOR SELECT TO newray_app
      USING (public.app_is_admin() OR user_id = public.app_current_user_id());
    CREATE POLICY notes_owner_insert ON public.personal_notes
      FOR INSERT TO newray_app
      WITH CHECK (public.app_is_admin() OR user_id = public.app_current_user_id());
    CREATE POLICY notes_owner_update ON public.personal_notes
      FOR UPDATE TO newray_app
      USING (public.app_is_admin() OR user_id = public.app_current_user_id())
      WITH CHECK (public.app_is_admin() OR user_id = public.app_current_user_id());
    CREATE POLICY notes_owner_delete ON public.personal_notes
      FOR DELETE TO newray_app
      USING (public.app_is_admin() OR user_id = public.app_current_user_id());
  END IF;
END $$;

-- user_column_preferences (user_id uuid)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_column_preferences') THEN
    DROP POLICY IF EXISTS newray_app_all ON public.user_column_preferences;
    DROP POLICY IF EXISTS ucp_owner_read ON public.user_column_preferences;
    DROP POLICY IF EXISTS ucp_owner_insert ON public.user_column_preferences;
    DROP POLICY IF EXISTS ucp_owner_update ON public.user_column_preferences;
    DROP POLICY IF EXISTS ucp_owner_delete ON public.user_column_preferences;

    CREATE POLICY ucp_owner_read ON public.user_column_preferences
      FOR SELECT TO newray_app
      USING (public.app_is_admin() OR user_id = public.app_current_user_id());
    CREATE POLICY ucp_owner_insert ON public.user_column_preferences
      FOR INSERT TO newray_app
      WITH CHECK (public.app_is_admin() OR user_id = public.app_current_user_id());
    CREATE POLICY ucp_owner_update ON public.user_column_preferences
      FOR UPDATE TO newray_app
      USING (public.app_is_admin() OR user_id = public.app_current_user_id())
      WITH CHECK (public.app_is_admin() OR user_id = public.app_current_user_id());
    CREATE POLICY ucp_owner_delete ON public.user_column_preferences
      FOR DELETE TO newray_app
      USING (public.app_is_admin() OR user_id = public.app_current_user_id());
  END IF;
END $$;

-- cartable_item_reads (user_id uuid)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'cartable_item_reads') THEN
    DROP POLICY IF EXISTS newray_app_all ON public.cartable_item_reads;
    DROP POLICY IF EXISTS cir_owner_read ON public.cartable_item_reads;
    DROP POLICY IF EXISTS cir_owner_insert ON public.cartable_item_reads;
    DROP POLICY IF EXISTS cir_owner_update ON public.cartable_item_reads;
    DROP POLICY IF EXISTS cir_owner_delete ON public.cartable_item_reads;
    DROP POLICY IF EXISTS cartable_reads_owner ON public.cartable_item_reads;

    CREATE POLICY cir_owner_read ON public.cartable_item_reads
      FOR SELECT TO newray_app
      USING (public.app_is_admin() OR user_id = public.app_current_user_id());
    CREATE POLICY cir_owner_insert ON public.cartable_item_reads
      FOR INSERT TO newray_app
      WITH CHECK (public.app_is_admin() OR user_id = public.app_current_user_id());
    CREATE POLICY cir_owner_update ON public.cartable_item_reads
      FOR UPDATE TO newray_app
      USING (public.app_is_admin() OR user_id = public.app_current_user_id())
      WITH CHECK (public.app_is_admin() OR user_id = public.app_current_user_id());
    CREATE POLICY cir_owner_delete ON public.cartable_item_reads
      FOR DELETE TO newray_app
      USING (public.app_is_admin() OR user_id = public.app_current_user_id());
  END IF;
END $$;

-- messages (sender_id/receiver_id text)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'messages') THEN
    DROP POLICY IF EXISTS newray_app_all ON public.messages;
    DROP POLICY IF EXISTS messages_anon_all ON public.messages;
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
  END IF;
END $$;

-- announcement_acknowledgments (user_id uuid)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'announcement_acknowledgments') THEN
    DROP POLICY IF EXISTS newray_app_all ON public.announcement_acknowledgments;
    DROP POLICY IF EXISTS ack_owner_read ON public.announcement_acknowledgments;
    DROP POLICY IF EXISTS ack_owner_insert ON public.announcement_acknowledgments;
    DROP POLICY IF EXISTS ack_owner_update ON public.announcement_acknowledgments;
    DROP POLICY IF EXISTS ack_owner_delete ON public.announcement_acknowledgments;

    CREATE POLICY ack_owner_read ON public.announcement_acknowledgments
      FOR SELECT TO newray_app
      USING (public.app_is_admin() OR user_id = public.app_current_user_id());
    CREATE POLICY ack_owner_insert ON public.announcement_acknowledgments
      FOR INSERT TO newray_app
      WITH CHECK (public.app_is_admin() OR user_id = public.app_current_user_id());
    CREATE POLICY ack_owner_update ON public.announcement_acknowledgments
      FOR UPDATE TO newray_app
      USING (public.app_is_admin() OR user_id = public.app_current_user_id())
      WITH CHECK (public.app_is_admin() OR user_id = public.app_current_user_id());
    CREATE POLICY ack_owner_delete ON public.announcement_acknowledgments
      FOR DELETE TO newray_app
      USING (public.app_is_admin() OR user_id = public.app_current_user_id());
  END IF;
END $$;

-- ============================================================================
-- ۵) Policy‌های admin-only برای جداول سیستمی
-- ============================================================================
DO $$
BEGIN
  -- group_permissions: فقط admin
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'group_permissions') THEN
    DROP POLICY IF EXISTS newray_app_all ON public.group_permissions;
    DROP POLICY IF EXISTS group_permissions_admin ON public.group_permissions;
    CREATE POLICY group_permissions_admin ON public.group_permissions
      FOR ALL TO newray_app
      USING (public.app_is_admin())
      WITH CHECK (public.app_is_admin());
  END IF;

  -- permission_definitions: همه خواندن، admin نوشتن
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'permission_definitions') THEN
    DROP POLICY IF EXISTS newray_app_all ON public.permission_definitions;
    DROP POLICY IF EXISTS permission_definitions_read ON public.permission_definitions;
    DROP POLICY IF EXISTS permission_definitions_write ON public.permission_definitions;
    CREATE POLICY permission_definitions_read ON public.permission_definitions
      FOR SELECT TO newray_app USING (true);
    CREATE POLICY permission_definitions_write ON public.permission_definitions
      FOR ALL TO newray_app
      USING (public.app_is_admin())
      WITH CHECK (public.app_is_admin());
  END IF;

  -- user_permission_overrides: فقط admin
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_permission_overrides') THEN
    DROP POLICY IF EXISTS newray_app_all ON public.user_permission_overrides;
    DROP POLICY IF EXISTS user_permission_overrides_admin ON public.user_permission_overrides;
    CREATE POLICY user_permission_overrides_admin ON public.user_permission_overrides
      FOR ALL TO newray_app
      USING (public.app_is_admin())
      WITH CHECK (public.app_is_admin());
  END IF;

  -- data_change_audit: فقط admin خواندن، همه درج
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'data_change_audit') THEN
    DROP POLICY IF EXISTS newray_app_all ON public.data_change_audit;
    DROP POLICY IF EXISTS data_change_audit_select_open ON public.data_change_audit;
    DROP POLICY IF EXISTS data_change_audit_select_admin ON public.data_change_audit;
    DROP POLICY IF EXISTS data_change_audit_insert_open ON public.data_change_audit;
    CREATE POLICY data_change_audit_select_admin ON public.data_change_audit
      FOR SELECT TO newray_app
      USING (public.app_is_admin());
    CREATE POLICY data_change_audit_insert_open ON public.data_change_audit
      FOR INSERT TO newray_app
      WITH CHECK (true);
  END IF;
END $$;

-- ============================================================================
-- ۶) GIN index روی jsonb‌های پرکاربرد
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_audit_new_data_gin ON public.data_change_audit USING GIN (new_data);
CREATE INDEX IF NOT EXISTS idx_audit_old_data_gin ON public.data_change_audit USING GIN (old_data);
CREATE INDEX IF NOT EXISTS idx_work_orders_labor_gin ON public.work_orders USING GIN (labor_details);
CREATE INDEX IF NOT EXISTS idx_work_orders_parts_gin ON public.work_orders USING GIN (used_parts);
CREATE INDEX IF NOT EXISTS idx_cartable_data_gin ON public.cartable_items USING GIN (data);
CREATE INDEX IF NOT EXISTS idx_report_payload_gin ON public.report_records USING GIN (payload);
CREATE INDEX IF NOT EXISTS idx_messages_read_by_gin ON public.messages USING GIN (read_by);
CREATE INDEX IF NOT EXISTS idx_personal_notes_tags_gin ON public.personal_notes USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_report_templates_body_gin ON public.report_templates USING GIN (body);

-- ============================================================================
-- ۷) ایندکس‌های گمشده روی FK‌ها
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_cartable_items_initiator ON public.cartable_items(initiator_id);
CREATE INDEX IF NOT EXISTS idx_cartable_items_assignee ON public.cartable_items(assignee_id);
CREATE INDEX IF NOT EXISTS idx_cartable_items_status ON public.cartable_items(status);
CREATE INDEX IF NOT EXISTS idx_cartable_items_module ON public.cartable_items(module);
CREATE INDEX IF NOT EXISTS idx_work_orders_status ON public.work_orders(status);
CREATE INDEX IF NOT EXISTS idx_work_orders_equipment ON public.work_orders(equipment_id);
CREATE INDEX IF NOT EXISTS idx_work_orders_requester ON public.work_orders(requester_id);
CREATE INDEX IF NOT EXISTS idx_workflow_history_cartable ON public.workflow_history(cartable_item_id);
CREATE INDEX IF NOT EXISTS idx_workflow_history_actor ON public.workflow_history(actor_id);

-- ============================================================================
-- ۸) اصلاح audit trigger (changed_by از app.user_id واقعی)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.audit_data_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
declare
  actor text;
  uid text;
begin
  uid := nullif(current_setting('app.user_id', true), '');
  actor := coalesce(
    uid,
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claim.email', true), ''),
    'app-local-user'
  );

  if tg_op = 'INSERT' then
    insert into public.data_change_audit (table_name, record_id, operation, changed_by, old_data, new_data)
    values (tg_table_name, new.id::text, 'INSERT', actor, null, to_jsonb(new));
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.data_change_audit (table_name, record_id, operation, changed_by, old_data, new_data)
    values (tg_table_name, coalesce(new.id::text, old.id::text), 'UPDATE', actor, to_jsonb(old), to_jsonb(new));
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.data_change_audit (table_name, record_id, operation, changed_by, old_data, new_data)
    values (tg_table_name, old.id::text, 'DELETE', actor, to_jsonb(old), null);
    return old;
  end if;

  return null;
end;
$$;
