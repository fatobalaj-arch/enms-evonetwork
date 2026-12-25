begin;

-- Electronic daily construction diary. This is additive: legacy contract tables,
-- reports and existing construction-book rows remain untouched.
create table if not exists public.evo_construction_book_days (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete restrict,
  diary_date date not null,
  status text not null default 'open' check (status in ('open','closed')),
  closed_at timestamptz,
  closed_by text not null default 'system',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(project_id, diary_date),
  check ((status = 'open' and closed_at is null) or (status = 'closed' and closed_at is not null))
);

create table if not exists public.evo_construction_book_daily_entries (
  id uuid primary key default gen_random_uuid(),
  day_id uuid not null references public.evo_construction_book_days(id) on delete restrict,
  source_report_type text not null check (source_report_type in ('work','gpon','text')),
  source_report_id uuid not null,
  source_item_id uuid,
  worker_name text,
  project_location text,
  report_status text,
  snapshot jsonb not null,
  snapshot_version integer not null default 1 check (snapshot_version > 0),
  captured_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(source_report_type, source_report_id, source_item_id)
);

create table if not exists public.evo_construction_book_corrections (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.evo_construction_book_daily_entries(id) on delete restrict,
  changed_by uuid not null references auth.users(id) on delete restrict,
  reason text not null check (length(trim(reason)) between 3 and 2000),
  before_snapshot jsonb not null,
  after_snapshot jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists evo_cb_days_date_status_idx
  on public.evo_construction_book_days(diary_date,status);
create index if not exists evo_cb_daily_entries_day_idx
  on public.evo_construction_book_daily_entries(day_id,captured_at);
create index if not exists evo_cb_daily_entries_report_idx
  on public.evo_construction_book_daily_entries(source_report_type,source_report_id);

alter table public.evo_construction_book_days enable row level security;
alter table public.evo_construction_book_daily_entries enable row level security;
alter table public.evo_construction_book_corrections enable row level security;
revoke all on public.evo_construction_book_days from anon, authenticated;
revoke all on public.evo_construction_book_daily_entries from anon, authenticated;
revoke all on public.evo_construction_book_corrections from anon, authenticated;
grant select,insert,update on public.evo_construction_book_days to authenticated;
grant select,insert,update on public.evo_construction_book_daily_entries to authenticated;
grant select,insert on public.evo_construction_book_corrections to authenticated;

drop policy if exists evo_cb_days_admin_all on public.evo_construction_book_days;
create policy evo_cb_days_admin_all on public.evo_construction_book_days
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists evo_cb_entries_admin_all on public.evo_construction_book_daily_entries;
create policy evo_cb_entries_admin_all on public.evo_construction_book_daily_entries
for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists evo_cb_corrections_admin_all on public.evo_construction_book_corrections;
create policy evo_cb_corrections_admin_all on public.evo_construction_book_corrections
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Keep a before-image for every director correction. Only the admin correction
-- RPC should update snapshots; direct writes are still constrained by RLS.
create or replace function private.evo_audit_construction_book_daily_entry()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := auth.uid();
begin
  if TG_OP = 'UPDATE' and old.snapshot is distinct from new.snapshot then
    if v_actor is null or not public.is_admin() then
      raise exception 'Vetëm drejtori mund të korrigjojë Librin Ndërtimor.';
    end if;
    insert into public.evo_construction_book_corrections
      (entry_id,changed_by,reason,before_snapshot,after_snapshot)
    values (
      old.id,v_actor,
      coalesce(nullif(current_setting('app.evo_diary_correction_reason',true),''),'Korrigjim nga drejtori'),
      old.snapshot,new.snapshot
    );
    new.snapshot_version := old.snapshot_version + 1;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists evo_cb_daily_entry_audit on public.evo_construction_book_daily_entries;
create trigger evo_cb_daily_entry_audit before update on public.evo_construction_book_daily_entries
for each row execute function private.evo_audit_construction_book_daily_entry();

-- Idempotent closeout worker. It closes today's electronic diary after 23:00
-- in Kosovo local time; no files are generated or downloaded automatically.
create or replace function public.evo_close_construction_book_days()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_local_now timestamp := now() at time zone 'Europe/Belgrade';
  v_count integer := 0;
begin
  if (v_local_now::time < time '23:00') then
    return 0;
  end if;

  insert into public.evo_construction_book_days(project_id,diary_date,status,closed_at,closed_by)
  select distinct r.project_id,r.report_date,'closed',now(),'system'
  from public.work_reports r
  where r.project_id is not null and r.report_date = v_local_now::date
  on conflict(project_id,diary_date) do update
    set status='closed',closed_at=coalesce(public.evo_construction_book_days.closed_at,excluded.closed_at),
        closed_by='system',updated_at=now()
    where public.evo_construction_book_days.status='open';

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.evo_close_construction_book_days() from public,anon,authenticated;
grant execute on function public.evo_close_construction_book_days() to service_role;

commit;
