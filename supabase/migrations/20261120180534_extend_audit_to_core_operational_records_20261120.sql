-- Extend the existing append-only audit trail to the core operational records.
-- This migration is intentionally additive; it does not change RLS, grants, or business data.
DO $$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'projects',
    'work_reports',
    'evo_priority_tasks',
    'evo_installations'
  ]
  LOOP
    IF to_regclass('public.' || v_table) IS NULL THEN
      RAISE EXCEPTION 'Required EVO audit table public.% does not exist', v_table;
    END IF;
  END LOOP;
END;
$$;

DROP TRIGGER IF EXISTS trg_evo_audit_change ON public.projects;
CREATE TRIGGER trg_evo_audit_change
AFTER INSERT OR UPDATE OR DELETE ON public.projects
FOR EACH ROW EXECUTE FUNCTION public.evo_capture_change_audit();

DROP TRIGGER IF EXISTS trg_evo_audit_change ON public.work_reports;
CREATE TRIGGER trg_evo_audit_change
AFTER INSERT OR UPDATE OR DELETE ON public.work_reports
FOR EACH ROW EXECUTE FUNCTION public.evo_capture_change_audit();

DROP TRIGGER IF EXISTS trg_evo_audit_change ON public.evo_priority_tasks;
CREATE TRIGGER trg_evo_audit_change
AFTER INSERT OR UPDATE OR DELETE ON public.evo_priority_tasks
FOR EACH ROW EXECUTE FUNCTION public.evo_capture_change_audit();

DROP TRIGGER IF EXISTS trg_evo_audit_change ON public.evo_installations;
CREATE TRIGGER trg_evo_audit_change
AFTER INSERT OR UPDATE OR DELETE ON public.evo_installations
FOR EACH ROW EXECUTE FUNCTION public.evo_capture_change_audit();
