
CREATE OR REPLACE FUNCTION public.evo_sync_work_qualification_position()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name text;
  v_unit text;
  v_qualification_id uuid;
BEGIN
  v_name := NULLIF(regexp_replace(trim(coalesce(NEW.name,'')), '[[:space:]]+', ' ', 'g'), '');
  v_unit := NULLIF(regexp_replace(trim(coalesce(NEW.unit,'')), '[[:space:]]+', ' ', 'g'), '');

  IF v_name IS NULL OR v_unit IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('work|' || lower(v_name) || '|' || lower(v_unit), 0)
  );

  SELECT p.id INTO v_qualification_id
  FROM public.positions p
  WHERE lower(trim(p.name)) = lower(v_name)
    AND lower(trim(p.unit)) = lower(v_unit)
  ORDER BY p.created_at, p.id
  LIMIT 1;

  IF v_qualification_id IS NULL THEN
    INSERT INTO public.positions(name, category, unit)
    VALUES (v_name, NEW.category, v_unit)
    RETURNING id INTO v_qualification_id;
  END IF;

  NEW.qualification_position_id := coalesce(NEW.qualification_position_id, v_qualification_id);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.evo_sync_work_qualification_position() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_evo_sync_work_qualification_position ON public.work_positions;
CREATE TRIGGER trg_evo_sync_work_qualification_position
BEFORE INSERT OR UPDATE OF name, unit, category, qualification_position_id
ON public.work_positions
FOR EACH ROW
EXECUTE FUNCTION public.evo_sync_work_qualification_position();

-- Backfill all existing work catalog entries through the same deterministic mapping.
UPDATE public.work_positions
SET qualification_position_id = qualification_position_id;

