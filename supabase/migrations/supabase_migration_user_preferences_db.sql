-- تنظیمات شخصی‌سازی کاربر در دیتابیس (تم، برف، حالت تاریک، آواتار)
-- + عرض ستون‌های جدول per-user

ALTER TABLE public.app_users
  ADD COLUMN IF NOT EXISTS color_theme text DEFAULT 'organizational',
  ADD COLUMN IF NOT EXISTS snow_mode boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS dark_mode boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.app_users.color_theme IS 'شناسه تم رنگی (colorThemes.id)';
COMMENT ON COLUMN public.app_users.snow_mode IS 'افکت بارش برف در UI';
COMMENT ON COLUMN public.app_users.dark_mode IS 'حالت تاریک/روشن';
COMMENT ON COLUMN public.app_users.avatar IS 'URL یا data URL تصویر پروفایل';

ALTER TABLE public.user_column_preferences
  ADD COLUMN IF NOT EXISTS column_widths jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.user_column_preferences.column_widths IS 'عرض ستون‌های جدول per-page (px)';

CREATE INDEX IF NOT EXISTS ix_app_users_color_theme ON public.app_users (color_theme) WHERE color_theme IS NOT NULL;

-- RPC لاگین — برگرداندن تنظیمات UI
CREATE OR REPLACE FUNCTION public.login_app_user(p_username text, p_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  u record;
  personnel jsonb;
  hash_val text;
BEGIN
  IF p_username IS NULL OR trim(p_username) = '' OR p_password IS NULL OR p_password = '' THEN
    RETURN NULL;
  END IF;

  SELECT * INTO u FROM public.app_users
  WHERE lower(username) = lower(trim(p_username))
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  hash_val := COALESCE(NULLIF(u.password_hash, ''), NULLIF(u.password, ''));
  IF hash_val IS NULL OR NOT public.verify_password_hash(p_password, hash_val) THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'full_name', p.full_name,
    'personnel_code', p.personnel_code,
    'profile_picture', p.profile_picture
  ) INTO personnel
  FROM public.personnel p
  WHERE p.id = u.personnel_id
  LIMIT 1;

  RETURN jsonb_build_object(
    'id', u.id,
    'username', u.username,
    'role', u.role,
    'isDefaultPassword', COALESCE(u.is_default_password, false),
    'fullName', COALESCE(personnel->>'full_name', u.username),
    'personnelCode', personnel->>'personnel_code',
    'avatar', COALESCE(u.avatar, personnel->>'profile_picture'),
    'colorTheme', COALESCE(NULLIF(trim(u.color_theme), ''), 'organizational'),
    'snowMode', COALESCE(u.snow_mode, false),
    'darkMode', COALESCE(u.dark_mode, false)
  );
END;
$$;

-- به‌روزرسانی تنظیمات UI کاربر (Cloud / fallback)
CREATE OR REPLACE FUNCTION public.update_app_user_preferences(
  p_user_id uuid,
  p_color_theme text DEFAULT NULL,
  p_snow_mode boolean DEFAULT NULL,
  p_dark_mode boolean DEFAULT NULL,
  p_avatar text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  u record;
  personnel jsonb;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE public.app_users
  SET
    color_theme = CASE
      WHEN p_color_theme IS NOT NULL THEN COALESCE(NULLIF(trim(p_color_theme), ''), 'organizational')
      ELSE color_theme
    END,
    snow_mode = CASE WHEN p_snow_mode IS NOT NULL THEN p_snow_mode ELSE snow_mode END,
    dark_mode = CASE WHEN p_dark_mode IS NOT NULL THEN p_dark_mode ELSE dark_mode END,
    avatar = CASE WHEN p_avatar IS NOT NULL THEN p_avatar ELSE avatar END
  WHERE id = p_user_id
  RETURNING * INTO u;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'full_name', p.full_name,
    'personnel_code', p.personnel_code,
    'profile_picture', p.profile_picture
  ) INTO personnel
  FROM public.personnel p
  WHERE p.id = u.personnel_id
  LIMIT 1;

  RETURN jsonb_build_object(
    'id', u.id,
    'username', u.username,
    'role', u.role,
    'isDefaultPassword', COALESCE(u.is_default_password, false),
    'fullName', COALESCE(personnel->>'full_name', u.username),
    'personnelCode', personnel->>'personnel_code',
    'avatar', COALESCE(u.avatar, personnel->>'profile_picture'),
    'colorTheme', COALESCE(NULLIF(trim(u.color_theme), ''), 'organizational'),
    'snowMode', COALESCE(u.snow_mode, false),
    'darkMode', COALESCE(u.dark_mode, false)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_app_user_preferences(uuid, text, boolean, boolean, text) TO anon, authenticated, newray_app;
