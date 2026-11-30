
CREATE OR REPLACE FUNCTION public.evo_sync_gpon_qualification_position()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_project_id uuid;
  v_name text;
  v_unit text;
  v_category text;
  v_qualification_id uuid;
  v_project_position_id uuid;
BEGIN
  SELECT r.project_id INTO v_project_id
  FROM public.evo_gpon_reports r
  WHERE r.id = NEW.report_id;

  IF v_project_id IS NULL THEN
    RAISE EXCEPTION 'GPON report % has no project; qualification mapping aborted', NEW.report_id;
  END IF;

  v_name := NULLIF(regexp_replace(trim(coalesce(NEW.position_name,'')), '[[:space:]]+', ' ', 'g'), '');
  v_unit := NULLIF(regexp_replace(trim(coalesce(NEW.unit,'')), '[[:space:]]+', ' ', 'g'), '');
  v_category := NULLIF(trim(coalesce(NEW.category,'')), '');

  IF v_name IS NULL OR v_unit IS NULL THEN
    RETURN NEW;
  END IF;

  -- Serialize creation for the same project/name/unit to prevent duplicate catalog rows.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_project_id::text || '|' || lower(v_name) || '|' || lower(v_unit), 0)
  );

  -- Match an exact qualification position first. Different names or units are never merged.
  SELECT p.id INTO v_qualification_id
  FROM public.positions p
  WHERE lower(trim(p.name)) = lower(v_name)
    AND lower(trim(p.unit)) = lower(v_unit)
  ORDER BY p.created_at, p.id
  LIMIT 1;

  IF v_qualification_id IS NULL THEN
    INSERT INTO public.positions(name, category, unit)
    VALUES (v_name, v_category, v_unit)
    RETURNING id INTO v_qualification_id;
  END IF;

  -- Ensure the project has a persistent position linked to the qualification catalog.
  SELECT pp.id INTO v_project_position_id
  FROM public.project_positions pp
  WHERE pp.project_id = v_project_id
    AND lower(trim(pp.name)) = lower(v_name)
    AND lower(trim(pp.unit)) = lower(v_unit)
  ORDER BY pp.created_at, pp.id
  LIMIT 1;

  IF v_project_position_id IS NULL THEN
    INSERT INTO public.project_positions
      (project_id, name, category, unit, qualification_position_id, is_active)
    VALUES
      (v_project_id, v_name, v_category, v_unit, v_qualification_id, true)
    RETURNING id INTO v_project_position_id;
  ELSE
    UPDATE public.project_positions
    SET qualification_position_id = coalesce(qualification_position_id, v_qualification_id),
        category = coalesce(category, v_category),
        updated_at = now()
    WHERE id = v_project_position_id;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.evo_sync_gpon_qualification_position() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_evo_sync_gpon_qualification_position ON public.evo_gpon_report_items;
CREATE TRIGGER trg_evo_sync_gpon_qualification_position
AFTER INSERT OR UPDATE OF report_id, position_name, category, unit
ON public.evo_gpon_report_items
FOR EACH ROW
EXECUTE FUNCTION public.evo_sync_gpon_qualification_position();

-- Backfill through the same trigger logic for historical lines that lack a project qualification link.
UPDATE public.evo_gpon_report_items i
SET position_name = i.position_name
WHERE EXISTS (
  SELECT 1 FROM public.evo_gpon_reports r
  WHERE r.id = i.report_id
)
AND NOT EXISTS (
  SELECT 1
  FROM public.evo_gpon_reports r
  JOIN public.project_positions pp
    ON pp.project_id = r.project_id
   AND lower(trim(pp.name)) = lower(trim(i.position_name))
   AND lower(trim(pp.unit)) = lower(trim(i.unit))
   AND pp.qualification_position_id IS NOT NULL
  WHERE r.id = i.report_id
);

