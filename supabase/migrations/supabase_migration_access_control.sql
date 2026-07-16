-- مدیریت دسترسی: تعریف مجوزها، دسترسی گروه، استثناهای کاربر

CREATE TABLE IF NOT EXISTS public.permission_definitions (
  key text PRIMARY KEY,
  label_fa text NOT NULL,
  category text NOT NULL DEFAULT 'عمومی',
  path text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.group_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.user_groups(id) ON DELETE CASCADE,
  permission_key text NOT NULL REFERENCES public.permission_definitions(key) ON DELETE CASCADE,
  granted boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT group_permissions_unique UNIQUE (group_id, permission_key)
);

CREATE TABLE IF NOT EXISTS public.user_permission_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
  permission_key text NOT NULL REFERENCES public.permission_definitions(key) ON DELETE CASCADE,
  granted boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_permission_overrides_unique UNIQUE (user_id, permission_key)
);

CREATE INDEX IF NOT EXISTS ix_group_permissions_group_id ON public.group_permissions (group_id);
CREATE INDEX IF NOT EXISTS ix_user_permission_overrides_user_id ON public.user_permission_overrides (user_id);

COMMENT ON TABLE public.permission_definitions IS 'فهرست مجوزهای قابل تنظیم (منو و مسیرها)';
COMMENT ON TABLE public.group_permissions IS 'دسترسی‌های هر گروه کاربری';
COMMENT ON TABLE public.user_permission_overrides IS 'استثناهای دسترسی برای کاربر خاص';

-- محاسبه دسترسی مؤثر: NULL = دسترسی کامل (ادمین یا گروه بدون تنظیم)
CREATE OR REPLACE FUNCTION public.get_effective_permissions(p_user_id uuid)
RETURNS text[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  u_role text;
  g_id uuid;
  g_configured boolean;
  result text[];
  rec record;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN ARRAY[]::text[];
  END IF;

  SELECT role INTO u_role FROM public.app_users WHERE id = p_user_id;
  IF NOT FOUND THEN
    RETURN ARRAY[]::text[];
  END IF;

  IF u_role = 'ADMIN' OR lower(trim(COALESCE(u_role, ''))) IN ('admin', 'super admin', 'administrator') THEN
    RETURN NULL;
  END IF;

  SELECT id INTO g_id
  FROM public.user_groups
  WHERE name = u_role OR code = u_role
  LIMIT 1;

  IF g_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT EXISTS(SELECT 1 FROM public.group_permissions WHERE group_id = g_id LIMIT 1)
  INTO g_configured;

  IF NOT g_configured THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(array_agg(permission_key), ARRAY[]::text[])
  INTO result
  FROM public.group_permissions
  WHERE group_id = g_id AND granted = true;

  FOR rec IN
    SELECT permission_key, granted
    FROM public.user_permission_overrides
    WHERE user_id = p_user_id
  LOOP
    IF rec.granted THEN
      IF NOT rec.permission_key = ANY(result) THEN
        result := array_append(result, rec.permission_key);
      END IF;
    ELSE
      result := array_remove(result, rec.permission_key);
    END IF;
  END LOOP;

  RETURN result;
END;
$$;

GRANT SELECT ON public.permission_definitions TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.group_permissions TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_permission_overrides TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_effective_permissions(uuid) TO anon, authenticated;
