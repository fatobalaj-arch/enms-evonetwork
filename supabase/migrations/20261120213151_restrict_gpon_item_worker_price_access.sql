-- Immediate GPON price privacy mitigation.
-- Existing EVO admin and worker screens already use these two views, so direct
-- table SELECT can be removed without changing their query paths.

create or replace function private.evo_admin_list_gpon_report_items()
returns setof public.evo_gpon_report_items
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  if not private.is_admin() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
    select i.*
    from public.evo_gpon_report_items as i
    order by i.created_at desc, i.id asc;
end;
$function$;

revoke all on function private.evo_admin_list_gpon_report_items() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.evo_admin_list_gpon_report_items() to authenticated;

create or replace view public.evo_admin_gpon_report_items
with (security_barrier = true, security_invoker = true)
as
select *
from private.evo_admin_list_gpon_report_items();

revoke all on public.evo_admin_gpon_report_items from anon;
grant select on public.evo_admin_gpon_report_items to authenticated;

-- Worker-facing view remains limited to quantities and descriptions.
revoke all on public.evo_worker_gpon_report_items from anon;
grant select on public.evo_worker_gpon_report_items to authenticated;

-- No direct SELECT of GPON prices or contract links from authenticated users.
revoke select on table public.evo_gpon_report_items from anon, authenticated, public;
revoke select (unit_price, approved_unit_price, contract_item_id)
  on table public.evo_gpon_report_items from anon, authenticated, public;
revoke insert (unit_price, approved_unit_price, contract_item_id),
  update (unit_price, approved_unit_price, contract_item_id)
  on table public.evo_gpon_report_items from anon, authenticated, public;
grant select (
  id,
  report_id,
  position_id,
  position_code,
  position_name,
  category,
  unit,
  quantity,
  note,
  approved_quantity,
  created_at,
  offered_quantity,
  source_report_item_id
) on table public.evo_gpon_report_items to authenticated;

