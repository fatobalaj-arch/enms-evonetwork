-- Central billing ledger for EVO. Apply only after the full application integration is ready.
create table if not exists public.evo_billing_entries (
  id uuid primary key default gen_random_uuid(),
  source_module text not null,
  source_record_id uuid not null,
  source_line_key text not null,
  project_id uuid not null references public.projects(id),
  contract_id uuid not null references public.evo_contracts(id),
  contract_item_id uuid not null references public.evo_contract_items(id),
  item_code text not null,
  description_snapshot text not null,
  unit_snapshot text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price_snapshot numeric(14,4) not null check (unit_price_snapshot >= 0),
  total_amount numeric(14,2) generated always as (round(quantity * unit_price_snapshot, 2)) stored,
  billing_status text not null default 'posted' check (billing_status in ('posted','void')),
  posted_at timestamptz not null default now(),
  voided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (source_module, source_record_id, source_line_key)
);

create index if not exists evo_billing_entries_project_posted_idx
  on public.evo_billing_entries(project_id, posted_at desc)
  where billing_status = 'posted';
create index if not exists evo_billing_entries_contract_item_idx
  on public.evo_billing_entries(contract_item_id);

alter table public.evo_billing_entries enable row level security;
revoke all on public.evo_billing_entries from anon, authenticated;
grant select on public.evo_billing_entries to authenticated;
grant all on public.evo_billing_entries to service_role;
drop policy if exists evo_billing_entries_admin_read on public.evo_billing_entries;
create policy evo_billing_entries_admin_read
  on public.evo_billing_entries for select to authenticated
  using (private.is_admin());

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
   where contract_id = v_contract_id and item_code = '42.0'
     and unit = 'konsumator';
  if not found then
    raise exception 'Faturimi nuk u krijua: pozicioni 42.0 mungon në kontratën e projektit.';
  end if;

  select * into v_item43
    from public.evo_contract_items
   where contract_id = v_contract_id and item_code = '43.0'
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
  do update set billing_status = 'posted', posted_at = now(), voided_at = null;

  return new;
end;
$$;

revoke all on function public.evo_sync_installation_billing() from public, anon, authenticated;

drop trigger if exists trg_evo_sync_installation_billing on public.evo_installations;
create trigger trg_evo_sync_installation_billing
after insert or update of status on public.evo_installations
for each row
when (tg_op = 'INSERT' or old.status is distinct from new.status)
execute function public.evo_sync_installation_billing();

-- Backfill already-completed installations exactly once. Price and description are snapshotted.
insert into public.evo_billing_entries
  (source_module, source_record_id, source_line_key, project_id, contract_id,
   contract_item_id, item_code, description_snapshot, unit_snapshot,
   quantity, unit_price_snapshot, billing_status)
select
  'installation', i.id, ci.item_code, p.id, p.contract_id,
  ci.id, ci.item_code, ci.description, ci.unit, 1, ci.unit_price, 'posted'
from public.evo_installations i
join public.evo_installation_batches b on b.id = i.batch_id
join public.projects p on p.id = b.project_id
join public.evo_contract_items ci
  on ci.contract_id = p.contract_id
 and ci.item_code in ('42.0','43.0')
 and ci.unit = 'konsumator'
where i.status = 'completed'
on conflict (source_module, source_record_id, source_line_key) do nothing;
