-- ماژول بازرسی فنی (Smart CHECKLIST) — جداول، RPC، تنظیمات اولیه

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- کاربران ماژول بازرسی (مستقل از app_users تا زمان مهاجرت داده)
CREATE TABLE IF NOT EXISTS public.defined_users (
  code text PRIMARY KEY,
  name text NOT NULL,
  org text DEFAULT '',
  password text,
  force_change_password boolean NOT NULL DEFAULT false,
  avatar_url text,
  role text NOT NULL DEFAULT 'operator'
);

CREATE TABLE IF NOT EXISTS public.defined_assets (
  code text PRIMARY KEY,
  name text NOT NULL,
  description text DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.job_cards (
  code text PRIMARY KEY,
  name text NOT NULL
);

CREATE TABLE IF NOT EXISTS public.defined_checklist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_card_code text REFERENCES public.job_cards(code) ON DELETE CASCADE,
  task text NOT NULL,
  description text DEFAULT '',
  sequence integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_defined_checklist_items_job_card
  ON public.defined_checklist_items(job_card_code, sequence);

CREATE TABLE IF NOT EXISTS public.asset_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_code text NOT NULL DEFAULT '',
  asset_number text NOT NULL,
  job_card_code text NOT NULL,
  job_card_name text DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_asset_schedules_asset
  ON public.asset_schedules(asset_number);

CREATE TABLE IF NOT EXISTS public.inspections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id text NOT NULL,
  equipment_name text NOT NULL,
  inspector_name text NOT NULL,
  inspector_code text NOT NULL,
  activity_name text,
  tracking_code text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'بازبینی',
  analysis_result text,
  timestamp timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inspections_inspector_code ON public.inspections(inspector_code);
CREATE INDEX IF NOT EXISTS idx_inspections_timestamp ON public.inspections(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_inspections_tracking_code ON public.inspections(tracking_code);

CREATE TABLE IF NOT EXISTS public.checklist_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id uuid NOT NULL REFERENCES public.inspections(id) ON DELETE CASCADE,
  task text NOT NULL,
  status text NOT NULL,
  comment text NOT NULL DEFAULT '',
  photo_url text,
  video_url text
);

CREATE INDEX IF NOT EXISTS idx_checklist_results_inspection_id
  ON public.checklist_results(inspection_id);

-- جدول legacy (fallback در کلاینت)
CREATE TABLE IF NOT EXISTS public.inspection_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id uuid NOT NULL REFERENCES public.inspections(id) ON DELETE CASCADE,
  task text NOT NULL,
  status text NOT NULL,
  comment text NOT NULL DEFAULT '',
  photo_url text,
  video_url text
);

CREATE TABLE IF NOT EXISTS public.user_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_code text NOT NULL,
  user_name text,
  login_timestamp timestamptz NOT NULL DEFAULT now(),
  ip_address text
);

CREATE INDEX IF NOT EXISTS idx_user_logs_login_timestamp
  ON public.user_logs(login_timestamp DESC);

-- تنظیمات key/value ماژول بازرسی (جدا از app_settings اصلی NewRay)
CREATE TABLE IF NOT EXISTS public.inspection_settings (
  key text PRIMARY KEY,
  value text NOT NULL
);

INSERT INTO public.inspection_settings (key, value) VALUES
  ('org_title', 'بازرسی فنی'),
  ('auto_logout_minutes', '5')
ON CONFLICT (key) DO NOTHING;

-- RPC: جزئیات بازرسی‌ها به‌همراه آیتم‌های چک‌لیست
CREATE OR REPLACE FUNCTION public.get_inspections_details_by_ids(p_ids uuid[])
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', i.id,
        'equipment_id', i.equipment_id,
        'equipment_name', i.equipment_name,
        'activity_name', i.activity_name,
        'timestamp', i.timestamp,
        'created_at', i.created_at,
        'inspector_name', i.inspector_name,
        'inspector_code', i.inspector_code,
        'tracking_code', i.tracking_code,
        'status', i.status,
        'analysis_result', i.analysis_result,
        'items', COALESCE(
          (
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', cr.id,
                'task', cr.task,
                'status', cr.status,
                'comment', cr.comment,
                'photo_url', cr.photo_url,
                'video_url', cr.video_url
              )
              ORDER BY cr.id
            )
            FROM public.checklist_results cr
            WHERE cr.inspection_id = i.id
          ),
          '[]'::jsonb
        )
      )
      ORDER BY i.timestamp DESC
    ),
    '[]'::jsonb
  )
  FROM public.inspections i
  WHERE i.id = ANY(p_ids);
$$;

-- RPC: نمای خلاصه با آمار آیتم‌ها
CREATE OR REPLACE FUNCTION public.get_inspections_overview_v2(
  p_start timestamptz,
  p_end timestamptz,
  p_inspector_code text,
  p_limit integer,
  p_offset integer
)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    jsonb_agg(row_to_json(overview)),
    '[]'::jsonb
  )
  FROM (
    SELECT
      i.id,
      i.equipment_id,
      i.equipment_name,
      i.activity_name,
      i.timestamp,
      i.inspector_name,
      i.inspector_code,
      i.tracking_code,
      i.status AS inspection_status,
      i.analysis_result,
      COUNT(cr.id)::integer AS checklist_total,
      COUNT(cr.id) FILTER (WHERE cr.status = 'PASS')::integer AS pass_count,
      COUNT(cr.id) FILTER (WHERE cr.status = 'FAIL')::integer AS fail_count,
      COUNT(cr.id) FILTER (WHERE cr.status = 'PENDING')::integer AS pending_count,
      CASE
        WHEN COUNT(cr.id) > 0 THEN
          ROUND(100.0 * COUNT(cr.id) FILTER (WHERE cr.status = 'PASS') / COUNT(cr.id), 2)
        ELSE 0
      END AS pass_percent,
      COALESCE(
        (
          SELECT jsonb_agg(f.task)
          FROM (
            SELECT cr2.task
            FROM public.checklist_results cr2
            WHERE cr2.inspection_id = i.id AND cr2.status = 'FAIL'
            ORDER BY cr2.id
            LIMIT 5
          ) f
        ),
        '[]'::jsonb
      ) AS fail_tasks_sample
    FROM public.inspections i
    LEFT JOIN public.checklist_results cr ON cr.inspection_id = i.id
    WHERE (p_start IS NULL OR i.timestamp >= p_start)
      AND (p_end IS NULL OR i.timestamp <= p_end)
      AND (p_inspector_code IS NULL OR i.inspector_code = p_inspector_code)
    GROUP BY i.id
    ORDER BY i.timestamp DESC
    LIMIT COALESCE(p_limit, 2000)
    OFFSET COALESCE(p_offset, 0)
  ) overview;
$$;

GRANT EXECUTE ON FUNCTION public.get_inspections_details_by_ids(uuid[]) TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_inspections_overview_v2(timestamptz, timestamptz, text, integer, integer) TO PUBLIC;
