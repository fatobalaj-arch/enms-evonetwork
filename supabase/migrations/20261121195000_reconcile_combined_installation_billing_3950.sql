-- Preserve source contract items 42.0 (EUR 21.00) and 43.0 (EUR 18.90).
-- Finance posts one combined EUR 39.90 installation line; contract catalog is never updated.
-- Previous component ledger rows remain void for audit and cannot be double-billed.
begin;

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
       set billing_status = 'void', voided_at = now()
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
     and item_code = '42.0' and unit = 'konsumator' and unit_price = 21.00;
  if not found then
    raise exception 'Faturimi nuk u krijua: pozicioni burimor 42.0 me tarifë EUR 21.00 mungon.';
  end if;

  select * into v_item43
    from public.evo_contract_items
   where contract_id = v_contract_id
     and item_code = '43.0' and unit = 'konsumator' and unit_price = 18.90;
  if not found then
    raise exception 'Faturimi nuk u krijua: pozicioni burimor 43.0 me tarifë EUR 18.90 mungon.';
  end if;

  insert into public.evo_billing_entries
    (source_module, source_record_id, source_line_key, project_id, contract_id,
     contract_item_id, item_code, description_snapshot, unit_snapshot,
     quantity, unit_price_snapshot, billing_status, posted_at, voided_at)
  values
    ('installation', new.id, '42.0+43.0', v_project_id, v_contract_id,
     v_item42.id, '42.0+43.0',
     'Instalim i plotë i klientit (bashkim i pozicioneve 42.0 + 43.0)',
     'konsumator', 1, 39.90, 'posted', now(), null)
  on conflict (source_module, source_record_id, source_line_key)
  do update set
    project_id = excluded.project_id,
    contract_id = excluded.contract_id,
    contract_item_id = excluded.contract_item_id,
    item_code = excluded.item_code,
    description_snapshot = excluded.description_snapshot,
    unit_snapshot = excluded.unit_snapshot,
    quantity = 1,
    unit_price_snapshot = 39.90,
    billing_status = 'posted',
    posted_at = now(),
    voided_at = null;

  return new;
end;
$$;

-- Preserve component postings as void audit history.
update public.evo_billing_entries
   set billing_status = 'void', voided_at = coalesce(voided_at, now())
 where source_module = 'installation'
   and source_line_key in ('42.0','43.0')
   and billing_status = 'posted';

-- Backfill one combined row for each completed installation only when both
-- original contract positions and their unchanged tariffs exist.
insert into public.evo_billing_entries
  (source_module, source_record_id, source_line_key, project_id, contract_id,
   contract_item_id, item_code, description_snapshot, unit_snapshot,
   quantity, unit_price_snapshot, billing_status, posted_at, voided_at)
select
  'installation', i.id, '42.0+43.0', p.id, p.contract_id,
  ci42.id, '42.0+43.0',
  'Instalim i plotë i klientit (bashkim i pozicioneve 42.0 + 43.0)',
  'konsumator', 1, 39.90, 'posted', now(), null
from public.evo_installations i
join public.evo_installation_batches b on b.id = i.batch_id
join public.projects p on p.id = b.project_id
join public.evo_contract_items ci42
  on ci42.contract_id = p.contract_id
 and ci42.item_code = '42.0'
 and ci42.unit = 'konsumator'
 and ci42.unit_price = 21.00
where i.status = 'completed'
  and exists (
    select 1
      from public.evo_contract_items ci43
     where ci43.contract_id = p.contract_id
       and ci43.item_code = '43.0'
       and ci43.unit = 'konsumator'
       and ci43.unit_price = 18.90
  )
on conflict (source_module, source_record_id, source_line_key)
do update set
  project_id = excluded.project_id,
  contract_id = excluded.contract_id,
  contract_item_id = excluded.contract_item_id,
  item_code = excluded.item_code,
  description_snapshot = excluded.description_snapshot,
  unit_snapshot = excluded.unit_snapshot,
  quantity = 1,
  unit_price_snapshot = 39.90,
  billing_status = 'posted',
  posted_at = now(),
  voided_at = null;

commit;
