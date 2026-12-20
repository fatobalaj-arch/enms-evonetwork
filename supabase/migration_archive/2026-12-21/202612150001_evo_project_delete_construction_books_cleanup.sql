-- Remove project-owned construction book rows before deleting a project.
-- Keep the FK constraints restrictive; cleanup is allowed only inside the
-- administrator-only evo_delete_project transaction.
CREATE OR REPLACE FUNCTION public.evo_cleanup_construction_books_before_project_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF current_setting('evo.project_delete', true) IS DISTINCT FROM 'on'
     OR NOT public.is_admin() THEN
    RETURN OLD;
  END IF;

  DELETE FROM public.evo_construction_book_entries e
  USING public.evo_construction_books b
  WHERE e.book_id = b.id
    AND b.project_id = OLD.id;

  DELETE FROM public.evo_construction_books
  WHERE project_id = OLD.id;

  RETURN OLD;
END;
$function$;

DROP TRIGGER IF EXISTS evo_cleanup_construction_books_before_project_delete
  ON public.projects;

CREATE TRIGGER evo_cleanup_construction_books_before_project_delete
BEFORE DELETE ON public.projects
FOR EACH ROW
EXECUTE FUNCTION public.evo_cleanup_construction_books_before_project_delete();

REVOKE ALL ON FUNCTION public.evo_cleanup_construction_books_before_project_delete() FROM PUBLIC, anon, authenticated;
