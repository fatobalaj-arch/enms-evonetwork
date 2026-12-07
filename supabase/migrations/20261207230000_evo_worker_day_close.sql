-- EVO worker daily close: durable server-side lock and audit trail.
create table if not exists public.evo_worker_day_closures (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.profiles(id) on delete restrict,
  report_date date not null,
  is_closed boolean not null default true,
  closed_at timestamptz,
  closed_by uuid references public.profiles(id) on delete set null,
  reopened_at timestamptz,
  reopened_by uuid references public.profiles(id) on delete set null,
  reopen_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint evo_worker_day_closures_worker_date_key unique(worker_id, report_date),
  constraint evo_worker_day_closures_audit_check check (
    (is_closed and closed_at is not null and closed_by is not null)
    or
    (not is_closed and reopened_at is not null and reopened_by is not null and length(coalesce(reopen_note,'')) >= 3)
  )
);

create index if not exists evo_worker_day_closures_date_idx
  on public.evo_worker_day_closures(report_date, worker_id);

alter table public.evo_worker_day_closures enable row level security;
revoke all on public.evo_worker_day_closures from anon, authenticated;
grant all on public.evo_worker_day_closures to service_role;

create or replace function public.evo_lock_worker_day_close_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.worker_id::text || ':' || new.report_date::text, 0));
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.evo_guard_work_report_day_close()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and new.worker_id = old.worker_id
     and new.report_date = old.report_date
     and new.project_id = old.project_id
     and new.project_subproject_id is not distinct from old.project_subproject_id
     and new.description is not distinct from old.description then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(new.worker_id::text || ':' || new.report_date::text, 0));

  if exists (
    select 1
    from public.evo_worker_day_closures c
    where c.worker_id = new.worker_id
      and c.report_date = new.report_date
      and c.is_closed is true
  ) then
    raise exception using
      errcode = '23514',
      message = 'EVO_DAY_CLOSED',
      detail = 'Dita e raportimit është mbyllur. Kërko rihapje nga administratori.';
  end if;

  return new;
end;
$$;

drop trigger if exists evo_worker_day_close_lock on public.evo_worker_day_closures;
create trigger evo_worker_day_close_lock
before insert or update on public.evo_worker_day_closures
for each row execute function public.evo_lock_worker_day_close_row();

drop trigger if exists evo_work_report_day_close_guard on public.work_reports;
create trigger evo_work_report_day_close_guard
before insert or update on public.work_reports
for each row execute function public.evo_guard_work_report_day_close();

revoke all on function public.evo_lock_worker_day_close_row() from public, anon, authenticated;
revoke all on function public.evo_guard_work_report_day_close() from public, anon, authenticated;
