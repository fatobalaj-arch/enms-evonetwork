-- Allow the guarded SECURITY DEFINER deletion RPC to pass the project DELETE trigger.
-- The transaction-local flag is set only inside evo_delete_project; checking current_user
-- ensures an authenticated caller cannot bypass this guard by setting a custom GUC.
CREATE OR REPLACE FUNCTION public.evo_prevent_project_physical_delete()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF current_setting('evo.project_delete', true) = 'on'
     AND (
       public.is_admin()
       OR current_user = 'postgres'
     ) THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'Fshirja fizike e projektit lejohet vetëm përmes procedurës së sigurt të administratorit.';
END;
$function$;
