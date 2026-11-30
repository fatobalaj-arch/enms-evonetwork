alter table public.project_positions
  add column if not exists contract_item_id uuid references public.evo_contract_items(id);

create or replace function public.evo_match_contract_item_for_project_position()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contract_id uuid;
  v_item_id uuid;
  v_price numeric;
  v_vat_included boolean;
  v_name text;
  v_unit text;
begin
  select p.contract_id into v_contract_id
  from public.projects p where p.id = new.project_id;
  if v_contract_id is null then return new; end if;

  select coalesce(c.vat_included, false) into v_vat_included
  from public.evo_contracts c where c.id = v_contract_id;

  v_name := lower(trim(coalesce(new.name, '')));
  v_unit := lower(trim(coalesce(new.unit, '')));

  if v_name ~ '^adss[[:space:]]*(12|24|48|72)[[:space:]]*f$'
     and v_unit in ('m', 'metër', 'meter', 'metre') then
    select id, unit_price into v_item_id, v_price
    from public.evo_contract_items
    where contract_id = v_contract_id and item_code = '32.0'
      and lower(unit) in ('metër','meter','metre','m') limit 1;
  elsif v_name in ('spajsim', 'spllajsim', 'splajsimi')
        and v_unit in ('fije','fiber','fibres') then
    select id, unit_price into v_item_id, v_price
    from public.evo_contract_items
    where contract_id = v_contract_id
      and description ilike '%Spllajsimi i fijeve%' and lower(unit) = 'fije' limit 1;
  elsif v_name in ('matja me otdr', 'otdr')
        and v_unit in ('fije','fiber','fibres') then
    select id, unit_price into v_item_id, v_price
    from public.evo_contract_items
    where contract_id = v_contract_id
      and description ilike '%Matjet e fijeve optike me OTDR%' and lower(unit) = 'fije' limit 1;
  else
    v_item_id := null;
    v_price := null;
  end if;

  new.contract_item_id := v_item_id;
  if v_item_id is not null then
    insert into public.project_position_prices
      (project_position_id, unit_price, price_basis, updated_at)
    values
      (new.id, v_price, case when v_vat_included then 'with_vat' else 'without_vat' end, now())
    on conflict (project_position_id) do update
      set unit_price = excluded.unit_price,
          price_basis = excluded.price_basis,
          updated_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_evo_match_contract_item_for_project_position on public.project_positions;
create trigger trg_evo_match_contract_item_for_project_position
before insert or update of name, unit, project_id on public.project_positions
for each row execute function public.evo_match_contract_item_for_project_position();

update public.project_positions
set name = name
where project_id = 'e047440d-f683-40c8-9922-662f6a185c93' and is_active = true;
