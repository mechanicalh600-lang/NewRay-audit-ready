-- ============================================================================
-- RC4: Three-Layer Logging Tables
-- ============================================================================
-- System Log   — خطاهای فنی، performance، debug
-- Audit Log    — چه کسی، چه کاری، کِی، روی کدام entity (retention ۷ سال)
-- Business Log — domain events (WO created، PM triggered، KPI crossed)
--
-- هر سه جدول traceId مشترک دارند تا یک request قابل ردیابی باشد.
-- ============================================================================

-- 🔧 FIX: اگر system_logs قدیمی (با schema متفاوت) وجود دارد، rename کن
-- schema_full.sql یک system_logs با ستون‌های (user_id, action, details) می‌سازد
-- ولی ما به system_logs با (timestamp, level, module, message) نیاز داریم
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='system_logs' AND column_name='action'
  ) THEN
    -- این جدول قدیمی است — rename کن
    ALTER TABLE public.system_logs RENAME TO system_logs_legacy;
    RAISE NOTICE 'system_logs legacy table renamed to system_logs_legacy';
  END IF;
END $$;

-- ===== System Log =====
CREATE TABLE IF NOT EXISTS public.system_logs (
  id          BIGSERIAL PRIMARY KEY,
  timestamp   TIMESTAMPTZ NOT NULL DEFAULT now(),
  level       TEXT NOT NULL CHECK (level IN ('DEBUG','INFO','WARN','ERROR','FATAL')),
  module      TEXT NOT NULL DEFAULT 'app',
  message     TEXT NOT NULL,
  context     JSONB NOT NULL DEFAULT '{}'::jsonb,
  trace_id    TEXT,
  user_id     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_system_logs_timestamp ON public.system_logs (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_system_logs_level     ON public.system_logs (level);
CREATE INDEX IF NOT EXISTS idx_system_logs_trace     ON public.system_logs (trace_id) WHERE trace_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_system_logs_module    ON public.system_logs (module);

-- retention policy: ۷ روز (اسکریپت پاکسازی جداگانه)
COMMENT ON TABLE public.system_logs IS 'System Log — خطاهای فنی و debug. Retention: ۷ روز.';

-- ===== Audit Log =====
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id           BIGSERIAL PRIMARY KEY,
  timestamp    TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_id     TEXT NOT NULL,
  actor_name   TEXT,
  action       TEXT NOT NULL,            -- CREATE, UPDATE, DELETE, APPROVE, REJECT, LOGIN, ...
  entity_type  TEXT NOT NULL,            -- work_order, asset, user, ...
  entity_id    TEXT NOT NULL,
  before_data  JSONB,                    -- snapshot قبل از تغییر
  after_data   JSONB,                    -- snapshot بعد از تغییر
  ip_address   INET,
  user_agent   TEXT,
  reason       TEXT,                     -- دلیل دستی کاربر (مثلاً دلیل لغو)
  trace_id     TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp  ON public.audit_logs (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor      ON public.audit_logs (actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity     ON public.audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action     ON public.audit_logs (action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_trace      ON public.audit_logs (trace_id) WHERE trace_id IS NOT NULL;

-- retention policy: ۷ سال (الزام انطباق)
COMMENT ON TABLE public.audit_logs IS 'Audit Log — چه کسی چه کاری کِی روی چه چیزی. Retention: ۷ سال (الزام قانونی).';

-- ===== Business Log =====
CREATE TABLE IF NOT EXISTS public.business_logs (
  id             BIGSERIAL PRIMARY KEY,
  timestamp      TIMESTAMPTZ NOT NULL DEFAULT now(),
  event_type     TEXT NOT NULL,          -- work_order.created, pm.generated, ...
  aggregate_type TEXT NOT NULL,          -- WorkOrder, Asset, ...
  aggregate_id   TEXT NOT NULL,
  actor_id       TEXT,
  payload        JSONB NOT NULL DEFAULT '{}'::jsonb,
  kpi_impact     JSONB,                  -- [{metric, delta}] — تأثیر روی KPI
  trace_id       TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_business_logs_timestamp     ON public.business_logs (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_business_logs_event_type    ON public.business_logs (event_type);
CREATE INDEX IF NOT EXISTS idx_business_logs_aggregate     ON public.business_logs (aggregate_type, aggregate_id);
CREATE INDEX IF NOT EXISTS idx_business_logs_actor         ON public.business_logs (actor_id) WHERE actor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_business_logs_trace         ON public.business_logs (trace_id) WHERE trace_id IS NOT NULL;

-- retention policy: ۱ سال
COMMENT ON TABLE public.business_logs IS 'Business Log — domain events. Retention: ۱ سال.';

-- ===== Domain Events (Event Bus persistent backend) =====
-- این جدول append-only است و به‌عنوان event store برای Domain Events استفاده می‌شود.
CREATE TABLE IF NOT EXISTS public.domain_events (
  id              BIGSERIAL PRIMARY KEY,
  event_id        TEXT NOT NULL UNIQUE,   -- idempotency key
  event_type      TEXT NOT NULL,
  aggregate_type  TEXT NOT NULL,
  aggregate_id    TEXT NOT NULL,
  actor_id        TEXT,
  payload         JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at     TIMESTAMPTZ NOT NULL,
  published_at    TIMESTAMPTZ,             -- زمان انتشار به Event Bus
  consumed_by     TEXT[] NOT NULL DEFAULT '{}', -- کدام consumer‌ها خوانده‌اند
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_domain_events_type      ON public.domain_events (event_type);
CREATE INDEX IF NOT EXISTS idx_domain_events_aggregate ON public.domain_events (aggregate_type, aggregate_id);
CREATE INDEX IF NOT EXISTS idx_domain_events_unpublished ON public.domain_events (occurred_at) WHERE published_at IS NULL;

COMMENT ON TABLE public.domain_events IS 'Domain Event Store — append-only. منبع حقیقت برای Event Bus persistent backend.';

-- ===== RLS Policies =====
-- فقط application role می‌تواند بنویسد (via SECURITY DEFINER functions در آینده)
ALTER TABLE public.system_logs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_logs  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.domain_events  ENABLE ROW LEVEL SECURITY;

-- اجازه INSERT به newray_app (نوشتن لاگ)
CREATE POLICY system_logs_insert ON public.system_logs   FOR INSERT TO newray_app WITH CHECK (true);
CREATE POLICY audit_logs_insert  ON public.audit_logs    FOR INSERT TO newray_app WITH CHECK (true);
CREATE POLICY business_logs_insert ON public.business_logs FOR INSERT TO newray_app WITH CHECK (true);
CREATE POLICY domain_events_insert ON public.domain_events FOR INSERT TO newray_app WITH CHECK (true);

-- فقط admin می‌تواند بخواند (با SET LOCAL)
CREATE POLICY system_logs_select_admin ON public.system_logs
  FOR SELECT TO newray_app USING (current_setting('app.is_admin', true) = 'true');
CREATE POLICY audit_logs_select_admin ON public.audit_logs
  FOR SELECT TO newray_app USING (current_setting('app.is_admin', true) = 'true');
CREATE POLICY business_logs_select_admin ON public.business_logs
  FOR SELECT TO newray_app USING (current_setting('app.is_admin', true) = 'true');
CREATE POLICY domain_events_select_admin ON public.domain_events
  FOR SELECT TO newray_app USING (current_setting('app.is_admin', true) = 'true');

-- ===== State Transitions Table (برای State Machine audit) =====
CREATE TABLE IF NOT EXISTS public.state_transitions (
  id            BIGSERIAL PRIMARY KEY,
  entity_type   TEXT NOT NULL,          -- 'work_order', 'pm_plan', ...
  entity_id     TEXT NOT NULL,
  from_state    TEXT NOT NULL,
  to_state      TEXT NOT NULL,
  trigger_name  TEXT NOT NULL,
  actor_id      TEXT,
  guard_passed  BOOLEAN NOT NULL DEFAULT true,
  guard_message TEXT,
  metadata      JSONB DEFAULT '{}'::jsonb,
  occurred_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_state_transitions_entity ON public.state_transitions (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_state_transitions_time   ON public.state_transitions (occurred_at DESC);

ALTER TABLE public.state_transitions ENABLE ROW LEVEL SECURITY;
CREATE POLICY state_transitions_insert ON public.state_transitions FOR INSERT TO newray_app WITH CHECK (true);
CREATE POLICY state_transitions_select_admin ON public.state_transitions
  FOR SELECT TO newray_app USING (current_setting('app.is_admin', true) = 'true');

COMMENT ON TABLE public.state_transitions IS 'State Machine Audit — همه transition‌های موفق و ناموفق.';
