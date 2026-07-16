-- ============================================================================
-- فاز ۵A: Password Policy قوی + Account Lockout
-- ============================================================================
-- بر اساس مانیفست معماری:
--   - حداقل ۱۰ کاراکتر (پیش‌نهاد)
--   - Complexity (uppercase, lowercase, digit, special)
--   - History (جدول password_history)
--   - Lockout (بعد از ۵ تلاش ناموفق)
-- ============================================================================

-- ============================================================================
-- ۱) جدول password_history — جلوگیری از استفاده مجدد رمز قدیمی
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.password_history (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
  password_hash text NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_password_history_user ON public.password_history(user_id, created_at DESC);

ALTER TABLE public.password_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_history FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS password_history_admin ON public.password_history;
CREATE POLICY password_history_admin ON public.password_history
  FOR ALL TO newray_app
  USING (public.app_is_admin())
  WITH CHECK (public.app_is_admin());

COMMENT ON TABLE public.password_history IS 'تاریخچه رمزهای عبور — برای جلوگیری از استفاده مجدد';

-- ============================================================================
-- ۲) جدول login_attempts — برای account lockout
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.login_attempts (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  username text NOT NULL,
  ip_address text,
  success boolean NOT NULL DEFAULT false,
  attempted_at timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_login_attempts_username_time ON public.login_attempts(username, attempted_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_time ON public.login_attempts(ip_address, attempted_at DESC);

ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_attempts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS login_attempts_admin ON public.login_attempts;
CREATE POLICY login_attempts_admin ON public.login_attempts
  FOR SELECT TO newray_app
  USING (public.app_is_admin());

COMMENT ON TABLE public.login_attempts IS 'تلاش‌های ورود — برای account lockout و audit';

-- ============================================================================
-- ۳) ستون‌های lockout در app_users
-- ============================================================================
ALTER TABLE public.app_users ADD COLUMN IF NOT EXISTS failed_login_count integer DEFAULT 0;
ALTER TABLE public.app_users ADD COLUMN IF NOT EXISTS locked_until timestamptz;

COMMENT ON COLUMN public.app_users.failed_login_count IS 'تعداد تلاش‌های ناموفق متوالی';
COMMENT ON COLUMN public.app_users.locked_until IS 'تاریخ انقضای قفل حساب';

-- ============================================================================
-- ۴) تابع check_password_policy — بررسی complexity رمز جدید
-- ============================================================================
CREATE OR REPLACE FUNCTION public.check_password_policy(p_password text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_min_length integer := COALESCE(NULLIF(current_setting('app.min_password_length', true), '')::integer, 10);
  v_has_upper boolean := false;
  v_has_lower boolean := false;
  v_has_digit boolean := false;
  v_has_special boolean := false;
  v_errors text[] := ARRAY[]::text[];
BEGIN
  -- طول
  IF length(p_password) < v_min_length THEN
    v_errors := array_append(v_errors, format('حداقل %s کاراکتر', v_min_length));
  END IF;

  -- uppercase
  IF p_password ~ '[A-Z]' THEN v_has_upper := true; END IF;
  -- lowercase
  IF p_password ~ '[a-z]' THEN v_has_lower := true; END IF;
  -- digit
  IF p_password ~ '[0-9]' THEN v_has_digit := true; END IF;
  -- special
  IF p_password ~ '[!@#$%^&*()_+\-=\[\]{};:''"\\|,.<>\/?`~]' THEN v_has_special := true; END IF;

  IF NOT v_has_upper THEN v_errors := array_append(v_errors, 'حداقل یک حرف بزرگ انگلیسی'); END IF;
  IF NOT v_has_lower THEN v_errors := array_append(v_errors, 'حداقل یک حرف کوچک انگلیسی'); END IF;
  IF NOT v_has_digit THEN v_errors := array_append(v_errors, 'حداقل یک عدد'); END IF;
  IF NOT v_has_special THEN v_errors := array_append(v_errors, 'حداقل یک کاراکتر خاص (!@#$...)'); END IF;

  RETURN jsonb_build_object(
    'valid', array_length(v_errors, 1) IS NULL,
    'errors', to_jsonb(v_errors),
    'requirements', jsonb_build_object(
      'min_length', v_min_length,
      'has_upper', v_has_upper,
      'has_lower', v_has_lower,
      'has_digit', v_has_digit,
      'has_special', v_has_special
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_password_policy(text) TO newray_app;

-- ============================================================================
-- ۵) تابع check_password_history — جلوگیری از استفاده مجدد
-- ============================================================================
CREATE OR REPLACE FUNCTION public.check_password_history(p_user_id uuid, p_password text, p_check_count integer DEFAULT 5)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hash text;
  v_old_hash text;
BEGIN
  -- دریافت hash فعلی کاربر
  SELECT password_hash INTO v_hash FROM public.app_users WHERE id = p_user_id;

  -- بررسی رمز فعلی
  IF v_hash IS NOT NULL AND public.verify_password_hash(p_password, v_hash) THEN
    RETURN false; -- رمز با رمز فعلی یکی است
  END IF;

  -- بررسی N رمز قبلی
  FOR v_old_hash IN
    SELECT password_hash FROM public.password_history
    WHERE user_id = p_user_id
    ORDER BY created_at DESC
    LIMIT p_check_count
  LOOP
    IF public.verify_password_hash(p_password, v_old_hash) THEN
      RETURN false; -- رمز با یکی از رمزهای قبلی یکی است
    END IF;
  END LOOP;

  RETURN true; -- رمز جدید است
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_password_history(uuid, text, integer) TO newray_app;

-- ============================================================================
-- ۶) تابع record_login_attempt — ثبت تلاش ورود + lockout
-- ============================================================================
CREATE OR REPLACE FUNCTION public.record_login_attempt(
  p_username text,
  p_ip_address text,
  p_success boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user RECORD;
  v_max_attempts integer := 5;
  v_lockout_minutes integer := 15;
  v_locked boolean := false;
BEGIN
  -- ثبت تلاش
  INSERT INTO public.login_attempts (username, ip_address, success)
  VALUES (p_username, p_ip_address, p_success);

  -- دریافت کاربر
  SELECT * INTO v_user FROM public.app_users WHERE lower(username) = lower(p_username) LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('locked', false, 'message', 'کاربر یافت نشد');
  END IF;

  IF p_success THEN
    -- ورود موفق → ریست شمارنده
    UPDATE public.app_users
    SET failed_login_count = 0, locked_until = NULL
    WHERE id = v_user.id;
    RETURN jsonb_build_object('locked', false);
  ELSE
    -- ورود ناموفق → افزایش شمارنده
    UPDATE public.app_users
    SET failed_login_count = failed_login_count + 1
    WHERE id = v_user.id
    RETURNING failed_login_count INTO v_user.failed_login_count;

    -- اگر از حد مجاز گذشت → قفل
    IF v_user.failed_login_count >= v_max_attempts THEN
      UPDATE public.app_users
      SET locked_until = now() + (v_lockout_minutes || ' minutes')::interval
      WHERE id = v_user.id;
      v_locked := true;
    END IF;

    RETURN jsonb_build_object(
      'locked', v_locked,
      'failed_count', v_user.failed_login_count,
      'max_attempts', v_max_attempts,
      'lockout_minutes', v_lockout_minutes,
      'message', CASE WHEN v_locked THEN format('حساب قفل شد. %s دقیقه بعد دوباره تلاش کنید.', v_lockout_minutes)
                      ELSE format('تلاش ناموفق. %s از %s تلاش باقی مانده.', v_max_attempts - v_user.failed_login_count, v_max_attempts)
                 END
    );
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_login_attempt(text, text, boolean) TO newray_app;

-- ============================================================================
-- ۷) تابع is_account_locked — بررسی قفل بودن حساب
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_account_locked(p_username text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN locked_until IS NOT NULL AND locked_until > now() THEN
      jsonb_build_object('locked', true, 'locked_until', locked_until, 'remaining_seconds', EXTRACT(EPOCH FROM (locked_until - now()))::integer)
    ELSE
      jsonb_build_object('locked', false)
  END
  FROM public.app_users
  WHERE lower(username) = lower(p_username)
  LIMIT 1
$$;

GRANT EXECUTE ON FUNCTION public.is_account_locked(text) TO newray_app;

-- ============================================================================
-- ۸) تابع save_password_with_history — ذخیره رمز جدید + تاریخچه
-- ============================================================================
CREATE OR REPLACE FUNCTION public.save_password_with_history(
  p_user_id uuid,
  p_new_hash text,
  p_changed_by text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- ذخیره hash قبلی در تاریخچه
  INSERT INTO public.password_history (user_id, password_hash)
  SELECT id, password_hash FROM public.app_users WHERE id = p_user_id AND password_hash IS NOT NULL;

  -- به‌روزرسانی رمز
  UPDATE public.app_users
  SET
    password_hash = p_new_hash,
    password = NULL,
    is_default_password = false,
    failed_login_count = 0,
    locked_until = NULL,
    updated_at = now()
  WHERE id = p_user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_password_with_history(uuid, text, text) TO newray_app;
