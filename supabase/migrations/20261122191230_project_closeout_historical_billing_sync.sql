-- Keep the automatic project closeout snapshot synchronized with billing and historical imports.
-- Closeout is derived data only; source reports, quantities and price snapshots are never rewritten here.

CREATE OR REPLACE FUNCTION public.evo_closeout_mark_billing_entry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_old_project uuid;
  v_new_project uuid;
BEGIN
  IF TG_OP <> 'INSERT' THEN v_old_project := OLD.project_id; END IF;
  IF TG_OP <> 'DELETE' THEN v_new_project := NEW.project_id; END IF;

  IF v_old_project IS NOT NULL THEN
    PERFORM public.evo_mark_project_closeout_dirty(v_old_project);
  END IF;
  IF v_new_project IS NOT NULL AND v_new_project IS DISTINCT FROM v_old_project THEN
    PERFORM public.evo_mark_project_closeout_dirty(v_new_project);
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.evo_closeout_mark_historical_import()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_old_project uuid;
  v_new_project uuid;
BEGIN
  IF TG_OP <> 'INSERT' THEN v_old_project := OLD.project_id; END IF;
  IF TG_OP <> 'DELETE' THEN v_new_project := NEW.project_id; END IF;

  IF v_old_project IS NOT NULL THEN
    PERFORM public.evo_mark_project_closeout_dirty(v_old_project);
  END IF;
  IF v_new_project IS NOT NULL AND v_new_project IS DISTINCT FROM v_old_project THEN
    PERFORM public.evo_mark_project_closeout_dirty(v_new_project);
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.evo_closeout_mark_historical_import_line()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_old_import uuid;
  v_new_import uuid;
  v_old_project uuid;
  v_new_project uuid;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    v_old_import := OLD.import_id;
    SELECT project_id INTO v_old_project
    FROM public.evo_historical_work_imports
    WHERE id = v_old_import;
  END IF;

  IF TG_OP <> 'DELETE' THEN
    v_new_import := NEW.import_id;
    SELECT project_id INTO v_new_project
    FROM public.evo_historical_work_imports
    WHERE id = v_new_import;
  END IF;

  IF v_old_project IS NOT NULL THEN
    PERFORM public.evo_mark_project_closeout_dirty(v_old_project);
  END IF;
  IF v_new_project IS NOT NULL AND v_new_project IS DISTINCT FROM v_old_project THEN
    PERFORM public.evo_mark_project_closeout_dirty(v_new_project);
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS evo_closeout_billing_entries_dirty ON public.evo_billing_entries;
CREATE TRIGGER evo_closeout_billing_entries_dirty
AFTER INSERT OR UPDATE OR DELETE ON public.evo_billing_entries
FOR EACH ROW EXECUTE FUNCTION public.evo_closeout_mark_billing_entry();

DROP TRIGGER IF EXISTS evo_closeout_historical_imports_dirty ON public.evo_historical_work_imports;
CREATE TRIGGER evo_closeout_historical_imports_dirty
AFTER INSERT OR UPDATE OR DELETE ON public.evo_historical_work_imports
FOR EACH ROW EXECUTE FUNCTION public.evo_closeout_mark_historical_import();

DROP TRIGGER IF EXISTS evo_closeout_historical_import_lines_dirty ON public.evo_historical_work_import_lines;
CREATE TRIGGER evo_closeout_historical_import_lines_dirty
AFTER INSERT OR UPDATE OR DELETE ON public.evo_historical_work_import_lines
FOR EACH ROW EXECUTE FUNCTION public.evo_closeout_mark_historical_import_line();

REVOKE ALL ON FUNCTION public.evo_closeout_mark_billing_entry() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.evo_closeout_mark_historical_import() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.evo_closeout_mark_historical_import_line() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.evo_closeout_mark_billing_entry() TO service_role;
GRANT EXECUTE ON FUNCTION public.evo_closeout_mark_historical_import() TO service_role;
GRANT EXECUTE ON FUNCTION public.evo_closeout_mark_historical_import_line() TO service_role;


-- A project cannot be closed while an intervention expense report still needs review.
-- Nor can it be closed while its derived closeout snapshot is stale or has unresolved positions.
CREATE OR REPLACE FUNCTION public.evo_project_closeout_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NEW.status IN ('completed','archived') AND OLD.status NOT IN ('completed','archived') THEN
    IF EXISTS (
      SELECT 1 FROM public.evo_priority_tasks t
      WHERE t.project_id = OLD.id AND t.is_active = true
    ) THEN
      RAISE EXCEPTION 'Projekti ka intervenime të hapura. Përfundo ose anulo intervenimet para mbylljes.';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.evo_installation_batches b
      JOIN public.evo_installations i ON i.batch_id = b.id
      WHERE b.project_id = OLD.id AND i.status IN ('available','claimed','in_progress')
    ) THEN
      RAISE EXCEPTION 'Projekti ka instalime të hapura. Përfundo ose liro porositë para mbylljes.';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.work_reports r
      WHERE r.project_id = OLD.id AND r.status = 'pending'
    ) THEN
      RAISE EXCEPTION 'Projekti ka raporte pune në pritje të verifikimit.';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.evo_gpon_reports g
      WHERE g.project_id = OLD.id AND g.status = 'pending'
    ) THEN
      RAISE EXCEPTION 'Projekti ka raporte GPON në pritje të verifikimit.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.evo_intervention_expense_reports r
      JOIN public.evo_priority_tasks t ON t.id = r.priority_task_id
      WHERE t.project_id = OLD.id AND r.status IN ('pending','review_required')
    ) THEN
      RAISE EXCEPTION 'Projekti ka raporte financiare të intervenimeve në pritje të verifikimit.';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.evo_project_closeout_state s
      WHERE s.project_id = OLD.id
        AND s.status = 'ready'
        AND s.refreshed_revision = s.source_revision
        AND s.last_error IS NULL
    ) THEN
      RAISE EXCEPTION 'Kolaudimi final i projektit nuk është gati. Kontrollo pozicionet pa lidhje ose çmim para mbylljes.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

