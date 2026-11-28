-- EVO Installations: independent daily order batches, atomic claims and immutable activity history.
create table if not exists public.evo_installation_batches (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Instalimet e ditës',
  source text not null default 'Telekomi',
  received_on date not null default (timezone('Europe/Pristina', now()))::date,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  is_published boolean not null default false,
  check (char_length(btrim(title)) between 2 and 160),
  check (char_length(btrim(source)) between 2 and 120)
);

create table if not exists public.evo_installations (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.evo_installation_batches(id) on delete restrict,
  external_order_no text,
  customer_name text not null,
  address text not null default '',
  area text not null default '',
  phone text not null default '',
  service_type text not null default 'Internet + TV',
  ott_username text,
  ott_code text,
  status text not null default 'available'
    check (status in ('available','claimed','in_progress','completed','not_possible')),
  claimed_by uuid references public.profiles(id),
  claimed_at timestamptz,
  comment text not null default '',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  check (char_length(btrim(customer_name)) between 2 and 200),
  check (char_length(address) <= 500 and char_length(area) <= 200 and char_length(phone) <= 60),
  check (char_length(coalesce(ott_username,'')) <= 200 and char_length(coalesce(ott_code,'')) <= 200),
  check (char_length(comment) <= 4000)
);

create table if not exists public.evo_installation_entries (
  id uuid primary key default gen_random_uuid(),
  installation_id uuid not null references public.evo_installations(id) on delete restrict,
  created_by uuid not null references public.profiles(id),
  entry_type text not null default 'material' check (entry_type in ('material','expense','work')),
  description text not null,
  quantity numeric(12,3) not null default 1 check (quantity > 0),
  unit text not null default 'copë',
  amount numeric(12,2) check (amount is null or amount >= 0),
  created_at timestamptz not null default now(),
  check (char_length(btrim(description)) between 2 and 300),
  check (char_length(unit) between 1 and 40)
);

create table if not exists public.evo_installation_events (
  id bigint generated always as identity primary key,
  installation_id uuid not null references public.evo_installations(id) on delete restrict,
  actor_id uuid not null references public.profiles(id),
  event_type text not null,
  old_status text,
  new_status text,
  comment text not null default '',
  created_at timestamptz not null default now(),
  check (char_length(event_type) between 2 and 60),
  check (char_length(comment) <= 4000)
);

create index if not exists evo_installations_batch_idx on public.evo_installations(batch_id, created_at desc);
create index if not exists evo_installations_available_idx on public.evo_installations(status, published_at desc) where status = 'available';
create index if not exists evo_installations_claimed_idx on public.evo_installations(claimed_by, status, updated_at desc);
create index if not exists evo_installation_entries_installation_idx on public.evo_installation_entries(installation_id, created_at);
create index if not exists evo_installation_events_installation_idx on public.evo_installation_events(installation_id, created_at desc);

alter table public.evo_installation_batches enable row level security;
alter table public.evo_installations enable row level security;
alter table public.evo_installation_entries enable row level security;
alter table public.evo_installation_events enable row level security;

revoke all on public.evo_installation_batches, public.evo_installations, public.evo_installation_entries, public.evo_installation_events from anon, authenticated;
grant all on public.evo_installation_batches, public.evo_installations, public.evo_installation_entries, public.evo_installation_events to service_role;
grant usage, select on sequence public.evo_installation_events_id_seq to service_role;

create or replace function public.evo_claim_installation(p_installation_id uuid, p_worker_id uuid)
returns public.evo_installations
language plpgsql
security invoker
set search_path = ''
as $$
declare v_row public.evo_installations;
begin
  update public.evo_installations
     set status = 'claimed', claimed_by = p_worker_id, claimed_at = now(), updated_at = now()
   where id = p_installation_id
     and status = 'available'
     and claimed_by is null
     and published_at is not null
  returning * into v_row;
  if not found then
    raise exception 'Porosia nuk është më e lirë. Rifresko listën.';
  end if;
  insert into public.evo_installation_events(installation_id, actor_id, event_type, old_status, new_status)
  values (p_installation_id, p_worker_id, 'claimed', 'available', 'claimed');
  return v_row;
end;
$$;

revoke all on function public.evo_claim_installation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.evo_claim_installation(uuid, uuid) to service_role;
