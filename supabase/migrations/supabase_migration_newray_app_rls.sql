-- ============================================================================
-- دسترسی RLS برای نقش API محلی (newray_app)
-- سیاست‌های قبلی فقط برای anon/authenticated (Supabase) بودند؛
-- newray_app بدون این policy هیچ سطری نمی‌بیند → لاگین و کل API خراب می‌شود.
-- احراز هویت per-user در لایه API (JWT) انجام می‌شود؛ RLS واقعی per-user = P2.
-- ============================================================================

DO $$
DECLARE
  t record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'newray_app') THEN
    RAISE NOTICE 'role newray_app not found — run supabase_migration_least_privilege_role.sql first';
    RETURN;
  END IF;

  FOR t IN
    SELECT c.relname AS tablename
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND c.relrowsecurity
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS newray_app_all ON public.%I', t.tablename);
    EXECUTE format(
      'CREATE POLICY newray_app_all ON public.%I FOR ALL TO newray_app USING (true) WITH CHECK (true)',
      t.tablename
    );
  END LOOP;
END $$;
