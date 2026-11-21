-- Keep contract source positions 42.0 (EUR 21.00) and 43.0 (EUR 18.90) unchanged.
-- One completed installation = one billing ledger row at their combined EUR 39.90.
-- Keep previous component rows as void audit history; never double-bill.
begin;

do $migration$
declare
  v_count integer;
  v_contract_id uuid;
begin
  select count(*), (array_agg(contract_id))[1]
    into v_count, v_contract_id
  from public.evo_contract_items
  where item_code = '42.0' and unit = 'konsumator';

  if v_count <> 1 or v_contract_id is null then
    raise exception 'Expected exactly one contract position 42.0 (konsumator); found %; refusing ambiguous installation tariff update.', v_count;
  end if;

  update public.evo_contract_items
     set description = 'Instalim i plotë i klientit (bashkim i pozicioneve 42.0 + 43.0)',
         unit_price = 39.90
   where contract_id = v_contract_id
     and item_code = '42.0'
     and unit = 'konsumator';
end;
$migration$;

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

-- Void the two historical component postings and preserve them for audit.
update public.evo_billing_entries
   set billing_status = 'void', voided_at = coalesce(voided_at, now())
 where source_module = 'installation'
   and source_line_key in ('42.0','43.0')
   and billing_status = 'posted';

-- Idempotently create exactly one combined EUR 39.90 row for each completed installation.
insert into public.evo_billing_entries
  (source_module, source_record_id, source_line_key, project_id, contract_id,
   contract_item_id, item_code, description_snapshot, unit_snapshot,
   quantity, unit_price_snapshot, billing_status, posted_at, voided_at)
select
  'installation', i.id, '42.0+43.0', p.id, p.contract_id,
  ci.id, '42.0+43.0',
  'Instalim i plotë i klientit (bashkim i pozicioneve 42.0 + 43.0)',
  'konsumator', 1, 39.90, 'posted', now(), null
from public.evo_installations i
join public.evo_installation_batches b on b.id = i.batch_id
join public.projects p on p.id = b.project_id
join public.evo_contract_items ci
  on ci.contract_id = p.contract_id
 and ci.item_code = '42.0'
 and ci.unit = 'konsumator'
 and ci.unit_price = 39.90
where i.status = 'completed'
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

create or replace function public.evo_sync_installation_billing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_id uuid;
  v_contract_id uuid;
  v_combined_item public.evo_contract_items%rowtype;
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

  select * into v_combined_item
    from public.evo_contract_items
   where contract_id = v_contract_id
     and item_code = '42.0'
     and unit = 'konsumator'
     and unit_price = 39.90;

  if not found then
    raise exception 'Faturimi nuk u krijua: pozicioni i kombinuar 42.0 me tarifë EUR 39.90 mungon në kontratën e projektit.';
  end if;

  insert into public.evo_billing_entries
    (source_module, source_record_id, source_line_key, project_id, contract_id,
     contract_item_id, item_code, description_snapshot, unit_snapshot,
     quantity, unit_price_snapshot, billing_status, posted_at, voided_at)
  values
    ('installation', new.id, '42.0+43.0', v_project_id, v_contract_id,
     v_combined_item.id, '42.0+43.0',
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

-- Void the two historical component postings and preserve them for audit.
update public.evo_billing_entries
   set billing_status = 'void', voided_at = coalesce(voided_at, now())
 where source_module = 'installation'
   and source_line_key in ('42.0','43.0')
   and billing_status = 'posted';

-- Idempotently create exactly one combined EUR 39.90 row for each completed installation.
insert into public.evo_billing_entries
  (source_module, source_record_id, source_line_key, project_id, contract_id,
   contract_item_id, item_code, description_snapshot, unit_snapshot,
   quantity, unit_price_snapshot, billing_status, posted_at, voided_at)
select
  'installation', i.id, '42.0+43.0', p.id, p.contract_id,
  ci.id, '42.0+43.0',
  'Instalim i plotë i klientit (bashkim i pozicioneve 42.0 + 43.0)',
  'konsumator', 1, 39.90, 'posted', now(), null
from public.evo_installations i
join public.evo_installation_batches b on b.id = i.batch_id
join public.projects p on p.id = b.project_id
join public.evo_contract_items ci
  on ci.contract_id = p.contract_id
 and ci.item_code = '42.0'
 and ci.unit = 'konsumator'
 and ci.unit_price = 39.90
where i.status = 'completed'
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
