CREATE OR REPLACE FUNCTION private.ensure_evo_project_finance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.evo_project_finance (project_id, created_by)
  VALUES (NEW.id, (SELECT auth.uid()))
  ON CONFLICT (project_id) DO NOTHING;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS evo_projects_create_finance ON public.projects;
CREATE TRIGGER evo_projects_create_finance
AFTER INSERT ON public.projects
FOR EACH ROW
EXECUTE FUNCTION private.ensure_evo_project_finance();
