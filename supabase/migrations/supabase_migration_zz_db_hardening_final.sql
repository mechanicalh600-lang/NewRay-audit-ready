-- ============================================================================
-- رفع نقاط ضعف بحرانی دیتابیس — بر اساس ERD و ممیزی واقعی
-- این migration ۴ مشکل بحرانی را رفع می‌کند:
--   ۱) FORCE RLS روی همه جداول
--   ۲) فعال‌سازی RLS روی جداول غیرفعال
--   ۳) GIN index روی jsonb‌های پرکاربرد
--   ۴) ON DELETE rules برای FK‌های critical
-- ============================================================================

-- ============================================================================
-- ۱) FORCE ROW LEVEL SECURITY روی همه جداول
-- ============================================================================
-- مشکل: RLS فعال است اما FORCE نشده → table owner می‌تواند bypass کند
-- راهکار: FORCE روی همه جداول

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
    RAISE NOTICE 'FORCE RLS applied on: %', t.tablename;
  END LOOP;
END $$;

-- ============================================================================
-- ۲) فعال‌سازی RLS روی جداول غیرفعال
-- ============================================================================
-- مشکل: ۴ جدول RLS غیرفعال دارند: group_permissions, permission_definitions,
--        tracking_code_sequences, user_permission_overrides

DO $$
BEGIN
  -- group_permissions: فقط admin خواندن/نوشتن
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'group_permissions') THEN
    ALTER TABLE public.group_permissions ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.group_permissions FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS newray_app_all ON public.group_permissions;
    DROP POLICY IF EXISTS group_permissions_admin ON public.group_permissions;
    CREATE POLICY group_permissions_admin ON public.group_permissions
      FOR ALL TO newray_app
      USING (public.app_current_user_is_admin())
      WITH CHECK (public.app_current_user_is_admin());
    RAISE NOTICE 'RLS enabled on group_permissions (admin-only)';
  END IF;

  -- permission_definitions: همه خواندن، admin نوشتن
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'permission_definitions') THEN
    ALTER TABLE public.permission_definitions ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.permission_definitions FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS newray_app_all ON public.permission_definitions;
    CREATE POLICY permission_definitions_read ON public.permission_definitions
      FOR SELECT TO newray_app USING (true);
    CREATE POLICY permission_definitions_write ON public.permission_definitions
      FOR ALL TO newray_app
      USING (public.app_current_user_is_admin())
      WITH CHECK (public.app_current_user_is_admin());
    RAISE NOTICE 'RLS enabled on permission_definitions';
  END IF;

  -- user_permission_overrides: admin خواندن/نوشتن
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_permission_overrides') THEN
    ALTER TABLE public.user_permission_overrides ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.user_permission_overrides FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS newray_app_all ON public.user_permission_overrides;
    CREATE POLICY user_permission_overrides_admin ON public.user_permission_overrides
      FOR ALL TO newray_app
      USING (public.app_current_user_is_admin())
      WITH CHECK (public.app_current_user_is_admin());
    RAISE NOTICE 'RLS enabled on user_permission_overrides (admin-only)';
  END IF;

  -- tracking_code_sequences: فقط API (SECURITY DEFINER) دسترسی دارد
  -- RLS غیرفعال می‌ماند چون فقط از طریق تابع safe استفاده می‌شود
END $$;

-- ============================================================================
-- ۳) GIN index روی jsonb‌های پرکاربرد
-- ============================================================================
-- مشکل: ۵۵ ستون jsonb اما فقط ۱ GIN index → query‌های کند روی JSON

-- data_change_audit.new_data (برای جستجو در audit)
CREATE INDEX IF NOT EXISTS idx_audit_new_data_gin
  ON public.data_change_audit USING GIN (new_data);

CREATE INDEX IF NOT EXISTS idx_audit_old_data_gin
  ON public.data_change_audit USING GIN (old_data);

-- work_orders.labor_details (برای جستجوی پرسنل در دستور کار)
CREATE INDEX IF NOT EXISTS idx_work_orders_labor_gin
  ON public.work_orders USING GIN (labor_details);

-- work_orders.used_parts (برای جستجوی قطعات مصرف‌شده)
CREATE INDEX IF NOT EXISTS idx_work_orders_parts_gin
  ON public.work_orders USING GIN (used_parts);

-- cartable_items.data (برای جستجو در داده‌های گردش کار)
CREATE INDEX IF NOT EXISTS idx_cartable_data_gin
  ON public.cartable_items USING GIN (data);

-- report_records.payload (برای فیلتر روی فیلدهای پویا)
CREATE INDEX IF NOT EXISTS idx_report_payload_gin
  ON public.report_records USING GIN (payload);

-- messages.read_by (برای بررسی خوانده‌شده)
CREATE INDEX IF NOT EXISTS idx_messages_read_by_gin
  ON public.messages USING GIN (read_by);

-- personal_notes.tags (برای جستجو با برچسب)
CREATE INDEX IF NOT EXISTS idx_personal_notes_tags_gin
  ON public.personal_notes USING GIN (tags);

-- report_templates.body (برای جستجو در قالب‌ها)
CREATE INDEX IF NOT EXISTS idx_report_templates_body_gin
  ON public.report_templates USING GIN (body);

-- ============================================================================
-- ۴) ON DELETE rules برای FK‌های critical
-- ============================================================================
-- مشکل: ۶۶ FK با NO ACTION — حذف والد خطا می‌دهد
-- راهکار: SET NULL برای FK‌های به app_users (حفظ داده تاریخی)

-- app_users FKs → SET NULL (حذف کاربر، داده تاریخی نگه داشته شود)
DO $$
BEGIN
  -- lab_reports.operator_id
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lab_reports_operator_id_fkey') THEN
    ALTER TABLE public.lab_reports DROP CONSTRAINT lab_reports_operator_id_fkey;
    ALTER TABLE public.lab_reports ADD CONSTRAINT lab_reports_operator_id_fkey
      FOREIGN KEY (operator_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  -- scale_reports.operator_id
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'scale_reports_operator_id_fkey') THEN
    ALTER TABLE public.scale_reports DROP CONSTRAINT scale_reports_operator_id_fkey;
    ALTER TABLE public.scale_reports ADD CONSTRAINT scale_reports_operator_id_fkey
      FOREIGN KEY (operator_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  -- warehouse_reports.operator_id
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'warehouse_reports_operator_id_fkey') THEN
    ALTER TABLE public.warehouse_reports DROP CONSTRAINT warehouse_reports_operator_id_fkey;
    ALTER TABLE public.warehouse_reports ADD CONSTRAINT warehouse_reports_operator_id_fkey
      FOREIGN KEY (operator_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  -- meeting_minutes.creator_id
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'meeting_minutes_creator_id_fkey') THEN
    ALTER TABLE public.meeting_minutes DROP CONSTRAINT meeting_minutes_creator_id_fkey;
    ALTER TABLE public.meeting_minutes ADD CONSTRAINT meeting_minutes_creator_id_fkey
      FOREIGN KEY (creator_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  -- work_orders.requester_id
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'work_orders_requester_id_fkey') THEN
    ALTER TABLE public.work_orders DROP CONSTRAINT work_orders_requester_id_fkey;
    ALTER TABLE public.work_orders ADD CONSTRAINT work_orders_requester_id_fkey
      FOREIGN KEY (requester_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  -- work_permits.requester_id
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'work_permits_requester_id_fkey') THEN
    ALTER TABLE public.work_permits DROP CONSTRAINT work_permits_requester_id_fkey;
    ALTER TABLE public.work_permits ADD CONSTRAINT work_permits_requester_id_fkey
      FOREIGN KEY (requester_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  -- work_permits.approver_id
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'work_permits_approver_id_fkey') THEN
    ALTER TABLE public.work_permits DROP CONSTRAINT work_permits_approver_id_fkey;
    ALTER TABLE public.work_permits ADD CONSTRAINT work_permits_approver_id_fkey
      FOREIGN KEY (approver_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  -- purchase_requests.requester_id
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'purchase_requests_requester_id_fkey') THEN
    ALTER TABLE public.purchase_requests DROP CONSTRAINT purchase_requests_requester_id_fkey;
    ALTER TABLE public.purchase_requests ADD CONSTRAINT purchase_requests_requester_id_fkey
      FOREIGN KEY (requester_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  -- technical_suggestions.user_id
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'technical_suggestions_user_id_fkey') THEN
    ALTER TABLE public.technical_suggestions DROP CONSTRAINT technical_suggestions_user_id_fkey;
    ALTER TABLE public.technical_suggestions ADD CONSTRAINT technical_suggestions_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  -- cartable_items.initiator_id
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cartable_items_initiator_id_fkey') THEN
    ALTER TABLE public.cartable_items DROP CONSTRAINT cartable_items_initiator_id_fkey;
    ALTER TABLE public.cartable_items ADD CONSTRAINT cartable_items_initiator_id_fkey
      FOREIGN KEY (initiator_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  -- cartable_items.assignee_id
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cartable_items_assignee_id_fkey') THEN
    ALTER TABLE public.cartable_items DROP CONSTRAINT cartable_items_assignee_id_fkey;
    ALTER TABLE public.cartable_items ADD CONSTRAINT cartable_items_assignee_id_fkey
      FOREIGN KEY (assignee_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  RAISE NOTICE 'ON DELETE SET NULL applied to critical FKs';
END $$;

-- ============================================================================
-- ۵) ایندکس‌های گمشده روی FK‌ها
-- ============================================================================
-- بررسی و ایجاد ایندکس روی FK‌هایی که ایندکس ندارند

CREATE INDEX IF NOT EXISTS idx_cartable_items_initiator ON public.cartable_items(initiator_id);
CREATE INDEX IF NOT EXISTS idx_cartable_items_assignee ON public.cartable_items(assignee_id);
CREATE INDEX IF NOT EXISTS idx_cartable_items_status ON public.cartable_items(status);
CREATE INDEX IF NOT EXISTS idx_cartable_items_module ON public.cartable_items(module);

CREATE INDEX IF NOT EXISTS idx_work_orders_status ON public.work_orders(status);
CREATE INDEX IF NOT EXISTS idx_work_orders_equipment ON public.work_orders(equipment_id);
CREATE INDEX IF NOT EXISTS idx_work_orders_requester ON public.work_orders(requester_id);
CREATE INDEX IF NOT EXISTS idx_work_orders_request_date ON public.work_orders(request_date);

CREATE INDEX IF NOT EXISTS idx_inspections_equipment ON public.inspections(equipment_uuid);
CREATE INDEX IF NOT EXISTS idx_inspection_results_inspection ON public.checklist_results(inspection_id);

CREATE INDEX IF NOT EXISTS idx_workflow_history_cartable ON public.workflow_history(cartable_item_id);
CREATE INDEX IF NOT EXISTS idx_workflow_history_actor ON public.workflow_history(actor_id);

CREATE INDEX IF NOT EXISTS idx_data_change_audit_changed_by ON public.data_change_audit(changed_by);
CREATE INDEX IF NOT EXISTS idx_data_change_audit_changed_at ON public.data_change_audit(changed_at DESC);

CREATE INDEX IF NOT EXISTS idx_messages_created_at ON public.messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_personal_notes_user_reminder ON public.personal_notes(user_id, reminder_date, reminder_time);

-- ============================================================================
-- ۶) Drop ستون legacy password (اگر همه کاربران مهاجرت کرده‌اند)
-- ============================================================================
-- مشکل: دو ستون موازی password (plain text) + password_hash (bcrypt)
-- توجه: فقط اگر مطمئن هستید همه کاربران password_hash دارند

-- بررسی امن قبل از drop:
DO $$
DECLARE
  plain_count integer;
BEGIN
  SELECT COUNT(*) INTO plain_count FROM public.app_users
    WHERE password IS NOT NULL AND password <> '';

  IF plain_count = 0 THEN
    -- امن برای drop
    ALTER TABLE public.app_users DROP COLUMN IF EXISTS password;
    RAISE NOTICE 'Legacy password column dropped (no plain passwords found)';
  ELSE
    RAISE NOTICE 'Cannot drop password column: % users still have plain passwords', plain_count;
  END IF;
END $$;

COMMENT ON SCHEMA public IS 'Database hardened: FORCE RLS + GIN indexes + ON DELETE rules + FK indexes';
