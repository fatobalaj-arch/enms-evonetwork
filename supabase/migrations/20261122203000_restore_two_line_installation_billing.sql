-- Restore the contract-native two-line billing rule for completed customer installations.
-- One installation remains one operational record; its financial ledger contains
-- exactly one position 42.0 line and one position 43.0 line, priced from the
-- contract assigned to the installation's project. Other work categories are untouched.

create or replace function public.evo_sync_installation_billing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_id uuid;
  v_contract_id uuid;
  v_item42 public.evo_contract_items%rowtype;
  v_item43 public.evo_contract_items%rowtype;
begin
  if tg_op = 'UPDATE' and old.status = 'completed' and new.status <> 'completed' then
    update public.evo_billing_entries
       set billing_status = 'void', voided_at = coalesce(voided_at, now())
     where source_module = 'installation'
       and source_record_id = new.id
       and billing_status = 'posted';
    return new;
  end if;

  if new.status <> 'completed' or (tg_op = 'UPDATE' and old.status = 'completed') then
    return new;
  end if;

  select b.project_id, p.contract_id
    into v_project_id, v_contract_id
    from public.evo_installation_batches b
    join public.projects p on p.id = b.project_id
   where b.id = new.batch_id;

  if v_project_id is null or v_contract_id is null then
    raise exception 'Faturimi nuk u krijua: projekti ose kontrata e instalimit mungon.';
  end if;

  select * into v_item42
    from public.evo_contract_items
   where contract_id = v_contract_id
     and item_code = '42.0'
     and unit = 'konsumator';
  if not found then
    raise exception 'Faturimi nuk u krijua: pozicioni 42.0 mungon në kontratën e projektit.';
  end if;

  select * into v_item43
    from public.evo_contract_items
   where contract_id = v_contract_id
     and item_code = '43.0'
     and unit = 'konsumator';
  if not found then
    raise exception 'Faturimi nuk u krijua: pozicioni 43.0 mungon në kontratën e projektit.';
  end if;

  insert into public.evo_billing_entries
    (source_module, source_record_id, source_line_key, project_id, contract_id,
     contract_item_id, item_code, description_snapshot, unit_snapshot,
     quantity, unit_price_snapshot, billing_status, posted_at, voided_at)
  values
    ('installation', new.id, '42.0', v_project_id, v_contract_id,
     v_item42.id, v_item42.item_code, v_item42.description, v_item42.unit,
     1, v_item42.unit_price, 'posted', now(), null),
    ('installation', new.id, '43.0', v_project_id, v_contract_id,
     v_item43.id, v_item43.item_code, v_item43.description, v_item43.unit,
     1, v_item43.unit_price, 'posted', now(), null)
  on conflict (source_module, source_record_id, source_line_key)
  do update set
    project_id = excluded.project_id,
    contract_id = excluded.contract_id,
    contract_item_id = excluded.contract_item_id,
    item_code = excluded.item_code,
    description_snapshot = excluded.description_snapshot,
    unit_snapshot = excluded.unit_snapshot,
    quantity = excluded.quantity,
    unit_price_snapshot = excluded.unit_price_snapshot,
    billing_status = 'posted',
    posted_at = now(),
    voided_at = null;

  return new;
end;
$$;

revoke all on function public.evo_sync_installation_billing() from public, anon, authenticated;
drop trigger if exists trg_evo_sync_installation_billing on public.evo_installations;
create trigger trg_evo_sync_installation_billing
after insert or update of status on public.evo_installations
for each row
execute function public.evo_sync_installation_billing();

-- Restore the two contract-native ledger lines for completed installations.
-- The unique source keys make this safe to re-run without double billing.
insert into public.evo_billing_entries
  (source_module, source_record_id, source_line_key, project_id, contract_id,
   contract_item_id, item_code, description_snapshot, unit_snapshot,
   quantity, unit_price_snapshot, billing_status, posted_at, voided_at)
select
  'installation', i.id, ci.item_code, p.id, p.contract_id,
  ci.id, ci.item_code, ci.description, ci.unit, 1, ci.unit_price, 'posted', now(), null
from public.evo_installations i
join public.evo_installation_batches b on b.id = i.batch_id
join public.projects p on p.id = b.project_id
join public.evo_contract_items ci
  on ci.contract_id = p.contract_id
 and ci.item_code in ('42.0','43.0')
 and ci.unit = 'konsumator'
where i.status = 'completed'
on conflict (source_module, source_record_id, source_line_key)
do update set
  project_id = excluded.project_id,
  contract_id = excluded.contract_id,
  contract_item_id = excluded.contract_item_id,
  item_code = excluded.item_code,
  description_snapshot = excluded.description_snapshot,
  unit_snapshot = excluded.unit_snapshot,
  quantity = excluded.quantity,
  unit_price_snapshot = excluded.unit_price_snapshot,
  billing_status = 'posted',
  posted_at = now(),
  voided_at = null;
