
CREATE OR REPLACE FUNCTION public.evo_sync_project_qualification_position()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name text;
  v_unit text;
  v_position_id uuid;
BEGIN
  v_name := NULLIF(regexp_replace(trim(coalesce(NEW.name,'')), '[[:space:]]+', ' ', 'g'), '');
  v_unit := NULLIF(regexp_replace(trim(coalesce(NEW.unit,'')), '[[:space:]]+', ' ', 'g'), '');

  IF v_name IS NULL OR v_unit IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('project|' || lower(NEW.project_id::text) || '|' || lower(v_name) || '|' || lower(v_unit), 0)
  );

  SELECT p.id INTO v_position_id
  FROM public.positions p
  WHERE lower(trim(p.name)) = lower(v_name)
    AND lower(trim(p.unit)) = lower(v_unit)
  ORDER BY p.created_at, p.id
  LIMIT 1;

  IF v_position_id IS NULL THEN
    INSERT INTO public.positions(name, category, unit)
    VALUES (v_name, NEW.category, v_unit)
    RETURNING id INTO v_position_id;
  END IF;

  NEW.qualification_position_id := coalesce(NEW.qualification_position_id, v_position_id);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.evo_sync_project_qualification_position() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_evo_sync_project_qualification_position ON public.project_positions;
CREATE TRIGGER trg_evo_sync_project_qualification_position
BEFORE INSERT OR UPDATE OF project_id, name, unit, category, qualification_position_id
ON public.project_positions
FOR EACH ROW
EXECUTE FUNCTION public.evo_sync_project_qualification_position();

-- Backfill missing qualification links in project catalogs using the same exact-name/unit rule.
UPDATE public.project_positions
SET qualification_position_id = qualification_position_id
WHERE qualification_position_id IS NULL;

