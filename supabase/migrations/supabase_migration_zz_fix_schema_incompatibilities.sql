-- ============================================================================
-- اصلاح ناسازگاری نوع ستون‌ها و ستون‌های گمشده
-- این migration سه مشکل بحرانی را رفع می‌کند:
--   ۱) messages.sender_id و receiver_id به text برمی‌گردند (برای پشتیبانی از GROUP با role)
--   ۲) cartable_items ستون‌های entity_id و entity_table را دریافت می‌کند
--   ۳) مقاوم‌سازی tracking_code در برابر race condition
-- 🔒 FIX: drop policies on messages BEFORE ALTER COLUMN TYPE
-- ============================================================================

-- ============================================================================
-- ۱) messages: برگرداندن sender_id و receiver_id به text
-- ============================================================================

-- ۱.۱) حذف همه policy‌های messages (الزامی قبل از ALTER COLUMN TYPE)
DO $$
DECLARE
  p record;
BEGIN
  FOR p IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'messages'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.messages', p.policyname);
  END LOOP;
END $$;

-- ۱.۲) حذف FK اگر وجود دارد (قبل از تغییر نوع)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_receiver_id_fkey') THEN
    ALTER TABLE public.messages DROP CONSTRAINT messages_receiver_id_fkey;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_sender_id_fkey') THEN
    ALTER TABLE public.messages DROP CONSTRAINT messages_sender_id_fkey;
  END IF;
END $$;

-- ۱.۳) تغییر receiver_id به text (اگر uuid است)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'receiver_id'
      AND data_type = 'uuid'
  ) THEN
    ALTER TABLE public.messages
      ALTER COLUMN receiver_id TYPE text USING receiver_id::text;
  END IF;
END $$;

-- ۱.۴) تغییر sender_id به text (اگر uuid است)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'sender_id'
      AND data_type = 'uuid'
  ) THEN
    ALTER TABLE public.messages
      ALTER COLUMN sender_id TYPE text USING sender_id::text;
  END IF;
END $$;

-- ۱.۵) بازسازی policy messages_participant (با text cast)
-- 🔒 FIX: استفاده از DO $$ برای سازگاری با PostgreSQL < 15
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'messages' AND policyname = 'messages_participant'
  ) THEN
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

-- ============================================================================
-- ۲) cartable_items: اضافه کردن ستون‌های entity_id و entity_table
-- ============================================================================

ALTER TABLE public.cartable_items ADD COLUMN IF NOT EXISTS entity_id text;
ALTER TABLE public.cartable_items ADD COLUMN IF NOT EXISTS entity_table text;

CREATE INDEX IF NOT EXISTS idx_cartable_items_entity
  ON public.cartable_items(entity_table, entity_id)
  WHERE entity_id IS NOT NULL;

-- ============================================================================
-- ۳) tracking_code: مقاوم‌سازی در برابر race condition
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.tracking_code_sequences (
  prefix text PRIMARY KEY,
  next_number integer NOT NULL DEFAULT 1
);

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

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'newray_app') THEN
    GRANT EXECUTE ON FUNCTION public.get_next_tracking_code_safe(text) TO newray_app;
  END IF;
END $$;
