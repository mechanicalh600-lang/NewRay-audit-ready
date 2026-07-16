-- ============================================================================
-- احراز هویت از طریق RPC — برای Supabase Cloud (GitHub Pages + PostgREST)
-- API محلی از /auth/v1/login استفاده می‌کند؛ این RPC مسیر معادل Cloud است.
-- ============================================================================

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
    'avatar', COALESCE(u.avatar, personnel->>'profile_picture')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.change_app_user_password(
  p_user_id uuid,
  p_current_password text,
  p_new_password text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  u record;
  hash_val text;
  new_hash text;
BEGIN
  IF p_user_id IS NULL OR p_current_password IS NULL OR p_new_password IS NULL THEN
    RETURN false;
  END IF;
  IF length(trim(p_new_password)) < 8 THEN
    RAISE EXCEPTION 'password too short';
  END IF;

  SELECT * INTO u FROM public.app_users WHERE id = p_user_id LIMIT 1;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  hash_val := COALESCE(NULLIF(u.password_hash, ''), NULLIF(u.password, ''));
  IF hash_val IS NULL OR NOT public.verify_password_hash(p_current_password, hash_val) THEN
    RETURN false;
  END IF;

  new_hash := crypt(p_new_password, gen_salt('bf', 12));
  UPDATE public.app_users
  SET password_hash = new_hash,
      password = NULL,
      is_default_password = false
  WHERE id = p_user_id;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.login_app_user(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_app_user_password(uuid, text, text) TO anon, authenticated;

COMMENT ON FUNCTION public.login_app_user IS 'Login for Supabase Cloud — returns user JSON or null; never exposes password fields';
COMMENT ON FUNCTION public.change_app_user_password IS 'Change password for Supabase Cloud auth path';
