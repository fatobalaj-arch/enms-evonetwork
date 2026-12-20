-- Keep the admin report-items view invoker-secure while hiding the
-- SECURITY DEFINER function from the exposed public API schema.
create or replace function private.evo_admin_list_work_report_items()
returns setof public.work_report_items
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if not private.is_admin() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
    select wi.*
    from public.work_report_items as wi
    order by wi.created_at desc, wi.id asc;
end;
$function$;

revoke all on function private.evo_admin_list_work_report_items() from public, anon;
grant execute on function private.evo_admin_list_work_report_items() to authenticated;

create or replace view public.evo_admin_work_report_items
with (security_barrier = true, security_invoker = true)
as
select *
from private.evo_admin_list_work_report_items();

revoke all on public.evo_admin_work_report_items from anon;
grant select on public.evo_admin_work_report_items to authenticated;

revoke all on function public.evo_admin_list_work_report_items() from public, anon, authenticated;
drop function public.evo_admin_list_work_report_items();
