-- Restrict worker reads to non-financial report columns.
revoke select on table public.work_report_items from authenticated;
grant select (id, report_id, position_id, quantity, unit, description, created_at)
on table public.work_report_items to authenticated;
alter view public.evo_admin_work_report_items set (security_invoker = false);

-- GPON report items contain both worker-submitted quantities and admin-only prices.
revoke select on table public.evo_gpon_report_items from authenticated;
grant select (
  id, report_id, position_id, position_code, position_name, category, unit,
  quantity, approved_quantity, note, created_at, offered_quantity,
  source_report_item_id, contract_item_id
) on table public.evo_gpon_report_items to authenticated;

create or replace view public.evo_admin_gpon_report_items
with (security_invoker = false)
as
select
  i.id, i.report_id, i.position_id, i.position_code, i.position_name,
  i.category, i.unit, i.quantity, i.unit_price, i.note,
  i.approved_quantity, i.approved_unit_price, i.created_at,
  i.offered_quantity, i.source_report_item_id, i.contract_item_id
from public.evo_gpon_report_items i
where private.is_admin();

grant select on public.evo_admin_gpon_report_items to authenticated;

-- Never trust financial approval fields submitted by a worker.
-- The contract-link trigger may still populate unit_price from the project's
-- official contract after this reset; direct worker reads of that column are revoked above.
create or replace function public.evo_link_report_line_to_contract()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_project_id uuid;
  v_project_contract_id uuid;
  v_position_contract_item_id uuid;
  v_contract_item_id uuid;
  v_contract_unit text;
  v_contract_price numeric;
  v_report_unit_key text;
  v_contract_unit_key text;
begin
  if not private.is_admin() and coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    new.unit_price := null;
    new.approved_unit_price := null;
    new.approved_quantity := null;
  end if;

  select r.project_id into v_project_id
  from public.evo_gpon_reports r
  where r.id = new.report_id;

  if v_project_id is null then
    raise exception 'Raporti i punës nuk u gjet.';
  end if;

  select p.contract_id into v_project_contract_id
  from public.projects p
  where p.id = v_project_id;

  if new.position_id is not null then
    select pp.contract_item_id into v_position_contract_item_id
    from public.project_positions pp
    where pp.id = new.position_id and pp.project_id = v_project_id;
    if not found then
      raise exception 'Pozicioni nuk i përket projektit të raportit.';
    end if;
    v_contract_item_id := coalesce(new.contract_item_id, v_position_contract_item_id);
  else
    v_contract_item_id := new.contract_item_id;
  end if;

  if v_contract_item_id is not null then
    select ci.unit, ci.unit_price into v_contract_unit, v_contract_price
    from public.evo_contract_items ci
    where ci.id = v_contract_item_id and ci.contract_id = v_project_contract_id;
    if not found then
      raise exception 'Pozicioni kontraktual nuk i përket kontratës së projektit.';
    end if;

    v_report_unit_key := case lower(trim(coalesce(new.unit, '')))
      when 'm' then 'metër'
      when 'metra' then 'metër'
      when 'meter' then 'metër'
      when 'copë' then 'copë'
      when 'copa' then 'copë'
      else lower(trim(new.unit))
    end;
    v_contract_unit_key := case lower(trim(coalesce(v_contract_unit, '')))
      when 'm' then 'metër'
      when 'metra' then 'metër'
      when 'meter' then 'metër'
      when 'copë' then 'copë'
      when 'copa' then 'copë'
      else lower(trim(v_contract_unit))
    end;

    if v_report_unit_key <> v_contract_unit_key then
      raise exception 'Njësia e raportuar (%) nuk përputhet me njësinë e kontratës (%).', new.unit, v_contract_unit;
    end if;

    new.contract_item_id := v_contract_item_id;
    if new.unit_price is null then
      new.unit_price := v_contract_price;
    end if;
  end if;

  return new;
end;
$function$;

