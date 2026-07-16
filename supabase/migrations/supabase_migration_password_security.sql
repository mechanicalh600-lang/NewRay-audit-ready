-- Password security: store bcrypt hashes in password_hash
-- 🔒 FIX: ستون password ممکن است قبلاً حذف شده باشد (توسط zz_db_hardening_final)

-- Ensure comment exists on password_hash (if column exists)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'app_users' AND column_name = 'password_hash'
  ) THEN
    COMMENT ON COLUMN public.app_users.password_hash IS 'bcrypt hash of user password; never expose via API';
  END IF;
END $$;

-- Comment on legacy password column (only if it still exists)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'app_users' AND column_name = 'password'
  ) THEN
    COMMENT ON COLUMN public.app_users.password IS 'DEPRECATED — plain text; cleared after migration';
  END IF;
END $$;

-- Ensure index exists for username lookups during login
CREATE INDEX IF NOT EXISTS idx_app_users_username_lower ON public.app_users (lower(username));
