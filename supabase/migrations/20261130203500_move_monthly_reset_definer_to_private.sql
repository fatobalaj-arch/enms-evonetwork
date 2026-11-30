-- Move the guarded monthly report reset implementation out of the exposed API schema.
-- The public RPC name remains stable for the EVO admin UI.
ALTER FUNCTION public.evo_reset_work_reports(text) SET SCHEMA private;

GRANT USAGE ON SCHEMA private TO authenticated;
REVOKE ALL ON FUNCTION private.evo_reset_work_reports(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.evo_reset_work_reports(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.evo_reset_work_reports(p_period_label text)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT private.evo_reset_work_reports(p_period_label);
$function$;

REVOKE ALL ON FUNCTION public.evo_reset_work_reports(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.evo_reset_work_reports(text) TO authenticated;
