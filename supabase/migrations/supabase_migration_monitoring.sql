-- مانیتoring: pg_stat_statements + helper کوئری‌های کند

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'pg_stat_statements: insufficient privilege — در postgresql.conf فعال کنید';
  WHEN OTHERS THEN
    RAISE NOTICE 'pg_stat_statements unavailable: %', SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION public.list_slow_queries(p_limit integer DEFAULT 20)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_stat_statements') THEN
    RETURN '[]'::jsonb;
  END IF;
  RETURN (
    SELECT coalesce(jsonb_agg(row_to_json(s)), '[]'::jsonb)
    FROM (
      SELECT
        left(query, 200) AS query_preview,
        calls,
        round(total_exec_time::numeric, 2) AS total_ms,
        round(mean_exec_time::numeric, 2) AS mean_ms,
        rows
      FROM pg_stat_statements
      WHERE query NOT LIKE '%pg_stat_statements%'
      ORDER BY total_exec_time DESC
      LIMIT greatest(1, least(coalesce(p_limit, 20), 100))
    ) s
  );
END;
$$;

REVOKE ALL ON FUNCTION public.list_slow_queries(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_slow_queries(integer) TO newray_app;
