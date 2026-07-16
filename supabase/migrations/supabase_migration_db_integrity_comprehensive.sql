-- اصلاح جامع یکپارچگی دیتابیس: FK، نوع ستون، RLS، ایندکس، پاک‌سازی داده
-- Idempotent — safe to re-run

-- ============================================================================
-- 1. پاک‌سازی داده‌های یتیم / legacy
-- ============================================================================

DO $$
DECLARE
  admin_id uuid;
  sender_is_text boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'sender_id'
      AND data_type = 'text'
  ) INTO sender_is_text;

  IF NOT sender_is_text THEN
    RETURN;
  END IF;

  SELECT id INTO admin_id FROM public.app_users WHERE lower(username) = 'admin' LIMIT 1;

  IF admin_id IS NOT NULL THEN
    UPDATE public.messages
    SET sender_id = admin_id::text
    WHERE sender_id IN ('1', 'admin', 'Admin', 'ADMIN')
       OR (sender_id IS NOT NULL AND length(trim(sender_id)) < 10);

    UPDATE public.messages
    SET sender_id = NULL
    WHERE sender_id IS NOT NULL
      AND sender_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';

    UPDATE public.messages
    SET receiver_id = NULL
    WHERE receiver_type = 'USER'
      AND receiver_id IS NOT NULL
      AND receiver_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
  END IF;
END $$;

UPDATE public.system_logs
SET user_id = NULL
WHERE user_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.app_users u WHERE u.id = system_logs.user_id);

UPDATE public.inspections i
SET equipment_id = e.code
FROM public.equipment e
WHERE i.equipment_uuid = e.id
  AND (i.equipment_id IS NULL OR i.equipment_id = '' OR i.equipment_id <> e.code);

-- ============================================================================
-- 2. نرمال‌سازی نوع ستون (text → uuid)
-- ============================================================================

-- policyها قبل از ALTER TYPE باید حذف شوند
DROP POLICY IF EXISTS messages_participant ON public.messages;
DROP POLICY IF EXISTS messages_anon_all ON public.messages;
DROP POLICY IF EXISTS newray_app_all ON public.messages;
DROP POLICY IF EXISTS cartable_reads_owner ON public.cartable_item_reads;
DROP POLICY IF EXISTS cartable_item_reads_all ON public.cartable_item_reads;
DROP POLICY IF EXISTS newray_app_all ON public.cartable_item_reads;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'sender_id'
      AND data_type = 'text'
  ) THEN
    ALTER TABLE public.messages
      ALTER COLUMN sender_id TYPE uuid USING NULLIF(trim(sender_id), '')::uuid;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'receiver_id'
      AND data_type = 'text'
  ) THEN
    ALTER TABLE public.messages
      ALTER COLUMN receiver_id TYPE uuid USING (
        CASE
          WHEN receiver_type = 'USER' AND receiver_id IS NOT NULL AND trim(receiver_id) <> ''
            THEN NULLIF(trim(receiver_id), '')::uuid
          ELSE NULL
        END
      );
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cartable_item_reads' AND column_name = 'user_id'
      AND data_type = 'text'
  ) THEN
    ALTER TABLE public.cartable_item_reads
      ALTER COLUMN user_id TYPE uuid USING user_id::uuid;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'workflow_history' AND column_name = 'actor_id'
      AND data_type = 'text'
  ) THEN
    ALTER TABLE public.workflow_history
      ALTER COLUMN actor_id TYPE uuid USING actor_id::uuid;
  END IF;
END $$;

-- بازگردانی policyهای anon (سازگاری Supabase)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'messages' AND policyname = 'messages_anon_all'
  ) THEN
    CREATE POLICY messages_anon_all ON public.messages
      FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'cartable_item_reads' AND policyname = 'cartable_item_reads_all'
  ) THEN
    CREATE POLICY cartable_item_reads_all ON public.cartable_item_reads
      FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
  END IF;
END $$;

-- ============================================================================
-- 3. Foreign keys (فقط در صورت نبود)
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_sender_id_fkey') THEN
    ALTER TABLE public.messages
      ADD CONSTRAINT messages_sender_id_fkey
      FOREIGN KEY (sender_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_receiver_id_fkey') THEN
    ALTER TABLE public.messages
      ADD CONSTRAINT messages_receiver_id_fkey
      FOREIGN KEY (receiver_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cartable_item_reads_user_id_fkey') THEN
    ALTER TABLE public.cartable_item_reads
      ADD CONSTRAINT cartable_item_reads_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES public.app_users(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workflow_history_cartable_item_id_fkey') THEN
    ALTER TABLE public.workflow_history
      ADD CONSTRAINT workflow_history_cartable_item_id_fkey
      FOREIGN KEY (cartable_item_id) REFERENCES public.cartable_items(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workflow_history_actor_id_fkey') THEN
    ALTER TABLE public.workflow_history
      ADD CONSTRAINT workflow_history_actor_id_fkey
      FOREIGN KEY (actor_id) REFERENCES public.app_users(id) ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shift_reports_supervisor_id_fkey') THEN
    ALTER TABLE public.shift_reports
      ADD CONSTRAINT shift_reports_supervisor_id_fkey
      FOREIGN KEY (supervisor_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'factory_goods_exits_requester_id_fkey') THEN
    ALTER TABLE public.factory_goods_exits
      ADD CONSTRAINT factory_goods_exits_requester_id_fkey
      FOREIGN KEY (requester_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'service_repair_requests_requester_id_fkey') THEN
    ALTER TABLE public.service_repair_requests
      ADD CONSTRAINT service_repair_requests_requester_id_fkey
      FOREIGN KEY (requester_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'personnel_missions_requester_id_fkey') THEN
    ALTER TABLE public.personnel_missions
      ADD CONSTRAINT personnel_missions_requester_id_fkey
      FOREIGN KEY (requester_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'system_logs_user_id_fkey') THEN
    ALTER TABLE public.system_logs
      ADD CONSTRAINT system_logs_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'import_tool_profiles_created_by_fkey') THEN
    ALTER TABLE public.import_tool_profiles
      ADD CONSTRAINT import_tool_profiles_created_by_fkey
      FOREIGN KEY (created_by) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'import_tool_profiles_updated_by_fkey') THEN
    ALTER TABLE public.import_tool_profiles
      ADD CONSTRAINT import_tool_profiles_updated_by_fkey
      FOREIGN KEY (updated_by) REFERENCES public.app_users(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ============================================================================
-- 4. ایندکس‌های FK و کوئری‌های پرتکرار
-- ============================================================================

CREATE INDEX IF NOT EXISTS ix_workflow_history_cartable_item_id ON public.workflow_history (cartable_item_id);
CREATE INDEX IF NOT EXISTS ix_workflow_history_actor_id ON public.workflow_history (actor_id);
CREATE INDEX IF NOT EXISTS ix_workflow_history_created_at ON public.workflow_history (created_at DESC);

CREATE INDEX IF NOT EXISTS ix_system_logs_user_id ON public.system_logs (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_system_logs_created_at ON public.system_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS ix_factory_goods_exits_requester_id ON public.factory_goods_exits (requester_id) WHERE requester_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_service_repair_requests_requester_id ON public.service_repair_requests (requester_id) WHERE requester_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_personnel_missions_requester_id ON public.personnel_missions (requester_id) WHERE requester_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS ix_import_tool_profiles_created_by ON public.import_tool_profiles (created_by) WHERE created_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS ix_messages_created_at ON public.messages (created_at DESC) WHERE created_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS ix_cartable_items_workflow_id ON public.cartable_items (workflow_id) WHERE workflow_id IS NOT NULL;

-- ============================================================================
-- 5. RLS — فعال‌سازی جداول بدون RLS + policy برای newray_app
-- ============================================================================

ALTER TABLE public.personal_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checklist_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.field_column_mappings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS inspections_all ON public.inspections;
CREATE POLICY inspections_all ON public.inspections
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS checklist_results_all ON public.checklist_results;
CREATE POLICY checklist_results_all ON public.checklist_results
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS field_column_mappings_all ON public.field_column_mappings;
CREATE POLICY field_column_mappings_all ON public.field_column_mappings
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- به‌روز policy پیام‌ها پس از uuid
DROP POLICY IF EXISTS messages_participant ON public.messages;
CREATE POLICY messages_participant ON public.messages
  FOR ALL TO newray_app
  USING (
    public.app_is_admin()
    OR sender_id = public.app_current_user_id()
    OR (receiver_type = 'USER' AND receiver_id = public.app_current_user_id())
  )
  WITH CHECK (
    public.app_is_admin()
    OR sender_id = public.app_current_user_id()
  );

DROP POLICY IF EXISTS cartable_reads_owner ON public.cartable_item_reads;
CREATE POLICY cartable_reads_owner ON public.cartable_item_reads
  FOR ALL TO newray_app
  USING (public.app_is_admin() OR user_id = public.app_current_user_id())
  WITH CHECK (public.app_is_admin() OR user_id = public.app_current_user_id());

-- newray_app_all روی جداول تازه RLS-enabled
DO $$
DECLARE
  t text;
  tables text[] := ARRAY['inspections', 'checklist_results', 'field_column_mappings', 'personal_notes'];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'newray_app') THEN
    RETURN;
  END IF;

  FOREACH t IN ARRAY tables
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS newray_app_all ON public.%I', t);
    IF t = 'personal_notes' THEN
      CONTINUE;
    END IF;
    EXECUTE format(
      'CREATE POLICY newray_app_all ON public.%I FOR ALL TO newray_app USING (true) WITH CHECK (true)',
      t
    );
  END LOOP;
END $$;

-- system_logs: فقط ادمین newray_app همه را ببیند؛ بقیه فقط لاگ خود
DROP POLICY IF EXISTS newray_app_all ON public.system_logs;
DROP POLICY IF EXISTS system_logs_scoped ON public.system_logs;
CREATE POLICY system_logs_scoped ON public.system_logs
  FOR ALL TO newray_app
  USING (public.app_is_admin() OR user_id = public.app_current_user_id())
  WITH CHECK (public.app_is_admin() OR user_id = public.app_current_user_id() OR user_id IS NULL);

-- ============================================================================
-- 6. محدودیت‌های یکپارچگی منطقی
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_receiver_user_uuid_chk') THEN
    ALTER TABLE public.messages ADD CONSTRAINT messages_receiver_user_uuid_chk
      CHECK (
        receiver_type IS DISTINCT FROM 'USER'
        OR receiver_id IS NOT NULL
      );
  END IF;
EXCEPTION
  WHEN check_violation THEN
    RAISE NOTICE 'messages_receiver_user_uuid_chk skipped — fix USER messages with null receiver first';
END $$;

-- همگام‌سازی equipment_id با equipment_uuid
CREATE OR REPLACE FUNCTION public.trg_inspections_sync_equipment_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.equipment_uuid IS NOT NULL THEN
    SELECT code INTO NEW.equipment_id FROM public.equipment WHERE id = NEW.equipment_uuid;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_inspections_sync_equipment_code ON public.inspections;
CREATE TRIGGER trg_inspections_sync_equipment_code
  BEFORE INSERT OR UPDATE OF equipment_uuid ON public.inspections
  FOR EACH ROW EXECUTE FUNCTION public.trg_inspections_sync_equipment_code();

-- ============================================================================
-- 7. ANALYZE برای بهینه‌سازی planner
-- ============================================================================

ANALYZE public.messages;
ANALYZE public.workflow_history;
ANALYZE public.cartable_item_reads;
ANALYZE public.system_logs;
ANALYZE public.inspections;
ANALYZE public.shift_reports;
ANALYZE public.factory_goods_exits;
ANALYZE public.service_repair_requests;
