-- Restore the closeout guard that exists in the repository's intended
-- 2026-12-02 guard definition but is not present in the live function body.
-- Additive/idempotent function replacement only; no project rows are modified.
CREATE OR REPLACE FUNCTION public.evo_project_closeout_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NEW.status IN ('completed','archived') AND OLD.status NOT IN ('completed','archived') THEN
    IF OLD.contract_id IS NULL THEN
      RAISE EXCEPTION 'Projekti nuk ka kontratë të lidhur. Kolaudimi nuk mund të mbyllet.';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.evo_priority_tasks t
      WHERE t.project_id = OLD.id AND t.is_active = true
    ) THEN
      RAISE EXCEPTION 'Projekti ka intervenime të hapura. Përfundo ose anulo intervenimet para mbylljes.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.evo_installation_batches b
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
        AND s.contract_id = OLD.contract_id
        AND s.status = 'ready'
        AND s.refreshed_revision = s.source_revision
        AND s.last_error IS NULL
        AND COALESCE(NULLIF(s.snapshot->'summary'->>'unmatched','')::integer, 999) = 0
        AND COALESCE(NULLIF(s.snapshot->'summary'->>'unpriced_or_conflicting','')::integer, 999) = 0
    ) THEN
      RAISE EXCEPTION 'Kolaudimi final nuk është gati për kontratën e këtij projekti. Kontrollo pozicionet pa lidhje, shtesat dhe çmimet në konflikt.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
