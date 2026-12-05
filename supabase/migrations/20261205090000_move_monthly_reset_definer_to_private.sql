-- Keep the monthly reset RPC name stable for the EVO admin UI while
-- moving its SECURITY DEFINER implementation out of the exposed public schema.
-- The underlying function already validates auth.uid() against an active admin.
begin;

alter function public.evo_reset_work_reports(text) set schema private;

revoke all on function private.evo_reset_work_reports(text) from public, anon;
grant execute on function private.evo_reset_work_reports(text) to authenticated;

create or replace function public.evo_reset_work_reports(p_period_label text)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select private.evo_reset_work_reports(p_period_label);
$function$;

revoke all on function public.evo_reset_work_reports(text) from public, anon;
grant execute on function public.evo_reset_work_reports(text) to authenticated;

commit;
