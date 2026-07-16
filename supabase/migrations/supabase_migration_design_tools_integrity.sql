-- Design tools integrity: FK constraints, query indexes, audit triggers
-- Idempotent — safe to re-run on newray

-- ========== 1. Clean orphan FK references ==========
UPDATE public.report_modules rm
SET definition_slug = NULL
WHERE definition_slug IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.report_definitions rd WHERE rd.slug = rm.definition_slug
  );

UPDATE public.process_modules pm
SET active_workflow_id = NULL
WHERE active_workflow_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.workflow_definitions wd WHERE wd.id = pm.active_workflow_id
  );

-- ========== 2. Foreign keys ==========
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'report_modules_definition_slug_fkey'
  ) THEN
    ALTER TABLE public.report_modules
      ADD CONSTRAINT report_modules_definition_slug_fkey
      FOREIGN KEY (definition_slug)
      REFERENCES public.report_definitions (slug)
      ON UPDATE CASCADE
      ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'process_modules_active_workflow_id_fkey'
  ) THEN
    ALTER TABLE public.process_modules
      ADD CONSTRAINT process_modules_active_workflow_id_fkey
      FOREIGN KEY (active_workflow_id)
      REFERENCES public.workflow_definitions (id)
      ON DELETE SET NULL;
  END IF;
END $$;

-- ========== 3. Query helpers for dynamic report routing ==========
CREATE INDEX IF NOT EXISTS ix_report_definitions_template_module_path
  ON public.report_definitions ((template_schema ->> 'modulePath'))
  WHERE (template_schema ->> 'modulePath') IS NOT NULL;

CREATE INDEX IF NOT EXISTS ix_process_modules_active_workflow
  ON public.process_modules (active_workflow_id)
  WHERE active_workflow_id IS NOT NULL;

-- ========== 4. Audit triggers on design-tool tables ==========
DO $$
DECLARE
  t text;
  tables text[] := array['process_modules', 'workflow_definitions', 'report_modules'];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_audit_%I ON public.%I', t, t);
      EXECUTE format(
        'CREATE TRIGGER trg_audit_%I AFTER INSERT OR UPDATE OR DELETE ON public.%I
         FOR EACH ROW EXECUTE FUNCTION public.audit_data_change()',
        t, t
      );
    END IF;
  END LOOP;
END $$;
