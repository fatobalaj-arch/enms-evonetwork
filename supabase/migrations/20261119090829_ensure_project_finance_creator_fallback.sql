CREATE OR REPLACE FUNCTION private.ensure_evo_project_finance()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_created_by uuid;
BEGIN
  v_created_by := (SELECT auth.uid());
  IF v_created_by IS NULL THEN
    SELECT p.id INTO v_created_by
    FROM public.profiles p
    WHERE p.role = 'admin' AND p.is_active = true
    ORDER BY p.created_at ASC
    LIMIT 1;
  END IF;

  IF v_created_by IS NULL THEN
    RAISE EXCEPTION 'Cannot create project finance record: no active administrator found';
  END IF;

  INSERT INTO public.evo_project_finance (project_id, created_by)
  VALUES (NEW.id, v_created_by)
  ON CONFLICT (project_id) DO NOTHING;

  RETURN NEW;
END;
$function$;
