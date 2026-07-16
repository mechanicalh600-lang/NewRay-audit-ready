-- ============================================================================
-- رفع فوری: تبدیل messages.sender_id و receiver_id به text
-- این اسکریپت را می‌توانید مستقیماً در psql یا pgAdmin اجرا کنید.
-- ============================================================================

BEGIN;

-- ۱) drop همه policyهای messages (الزامی قبل از ALTER TYPE)
DROP POLICY IF EXISTS messages_participant ON public.messages;
DROP POLICY IF EXISTS messages_anon_all ON public.messages;
DROP POLICY IF EXISTS newray_app_all ON public.messages;

-- ۲) حذف Foreign Key‌ها اگر وجود دارند (قبل از تغییر نوع)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_receiver_id_fkey') THEN
    ALTER TABLE public.messages DROP CONSTRAINT messages_receiver_id_fkey;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_sender_id_fkey') THEN
    ALTER TABLE public.messages DROP CONSTRAINT messages_sender_id_fkey;
  END IF;
END $$;

-- ۳) تبدیل receiver_id به text (اگر uuid است)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'receiver_id'
      AND data_type = 'uuid'
  ) THEN
    ALTER TABLE public.messages ALTER COLUMN receiver_id TYPE text USING receiver_id::text;
    RAISE NOTICE 'receiver_id: uuid → text';
  ELSE
    RAISE NOTICE 'receiver_id از قبل text است.';
  END IF;
END $$;

-- ۴) تبدیل sender_id به text (اگر uuid است)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'sender_id'
      AND data_type = 'uuid'
  ) THEN
    ALTER TABLE public.messages ALTER COLUMN sender_id TYPE text USING sender_id::text;
    RAISE NOTICE 'sender_id: uuid → text';
  ELSE
    RAISE NOTICE 'sender_id از قبل text است.';
  END IF;
END $$;

-- ۵) افزودن entity_id و entity_table به cartable_items
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cartable_items' AND column_name = 'entity_id'
  ) THEN
    ALTER TABLE public.cartable_items ADD COLUMN entity_id text;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'cartable_items' AND column_name = 'entity_table'
  ) THEN
    ALTER TABLE public.cartable_items ADD COLUMN entity_table text;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_cartable_items_entity
  ON public.cartable_items(entity_table, entity_id)
  WHERE entity_id IS NOT NULL;

-- ۶) ایجاد جدول tracking_code_sequences
CREATE TABLE IF NOT EXISTS public.tracking_code_sequences (
  prefix text PRIMARY KEY,
  next_number integer NOT NULL DEFAULT 1
);

-- ۷) تابع thread-safe برای tracking code
CREATE OR REPLACE FUNCTION public.get_next_tracking_code_safe(prefix_input text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  next_num integer;
BEGIN
  INSERT INTO public.tracking_code_sequences (prefix, next_number)
  VALUES (prefix_input, 1)
  ON CONFLICT (prefix)
  DO UPDATE SET next_number = public.tracking_code_sequences.next_number + 1
  RETURNING next_number INTO next_num;
  RETURN prefix_input || lpad(next_num::text, 4, '0');
END;
$$;

-- ۸) اطمینان از وجود تابع app_current_user_is_admin()
CREATE OR REPLACE FUNCTION public.app_current_user_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT current_setting('app.role', true) ILIKE ANY(ARRAY['admin', 'super admin', 'administrator', 'مدیر سیستم'])
$$;

-- ۹) بازسازی policy مناسب messages (با text cast)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'messages' AND policyname = 'messages_participant'
  ) THEN
    CREATE POLICY messages_participant ON public.messages
      FOR ALL TO newray_app
      USING (
        public.app_current_user_is_admin()
        OR sender_id::text = current_setting('app.user_id', true)
        OR (receiver_type = 'USER' AND receiver_id::text = current_setting('app.user_id', true))
        OR receiver_type = 'ALL'
        OR (receiver_type = 'GROUP' AND receiver_id::text = current_setting('app.role', true))
      )
      WITH CHECK (
        public.app_current_user_is_admin()
        OR sender_id::text = current_setting('app.user_id', true)
      );
  END IF;
END $$;

COMMIT;

-- ============================================================================
-- بررسی نهایی
-- ============================================================================
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND ((table_name = 'messages' AND column_name IN ('sender_id', 'receiver_id'))
       OR (table_name = 'cartable_items' AND column_name IN ('entity_id', 'entity_table')))
ORDER BY table_name, column_name;

-- خروجی مورد انتظار:
-- messages | receiver_id | text
-- messages | sender_id   | text
-- cartable_items | entity_id    | text
-- cartable_items | entity_table | text
