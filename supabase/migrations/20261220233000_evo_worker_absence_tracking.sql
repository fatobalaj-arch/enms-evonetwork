-- EVO: admin-only unjustified worker absences, fixed EUR 50 deduction, immutable monthly archive.
begin;

alter table public.evo_worker_payroll
  add column if not exists absence_deduction numeric(14,2) not null default 0;
alter table public.evo_worker_payroll
  drop constraint if exists evo_worker_payroll_absence_deduction_check;
alter table public.evo_worker_payroll
  add constraint evo_worker_payroll_absence_deduction_check check (absence_deduction >= 0);
alter table public.evo_worker_payroll
  alter column total_amount set expression as (
    greatest(0::numeric, round(base_amount + additions - deductions - absence_deduction, 2))
  );
ANALYZE public.evo_worker_payroll;
alter table public.evo_worker_payroll
  drop constraint if exists evo_worker_payroll_check;
alter table public.evo_worker_payroll
  add constraint evo_worker_payroll_check
  check (paid_amount <= greatest(0::numeric, base_amount + additions - deductions - absence_deduction));

create table if not exists public.evo_worker_absences (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.profiles(id) on delete restrict,
  absence_date date not null,
  absence_type text not null default 'unjustified' check (absence_type = 'unjustified'),
  note text,
  deduction_amount numeric(14,2) not null default 50.00 check (deduction_amount = 50.00),
  is_voided boolean not null default false,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  voided_by uuid references public.profiles(id) on delete restrict,
  voided_at timestamptz,
  void_note text,
  constraint evo_worker_absences_void_state_check check (
    (is_voided = false and voided_by is null and voided_at is null)
    or (is_voided = true and voided_by is not null and voided_at is not null)
  )
);

create unique index if not exists evo_worker_absences_one_active_day_idx
  on public.evo_worker_absences(worker_id, absence_date)
  where is_voided = false;
create index if not exists evo_worker_absences_month_worker_idx
  on public.evo_worker_absences((date_trunc('month', absence_date)::date), worker_id)
  where is_voided = false;

alter table public.evo_worker_absences enable row level security;
drop policy if exists evo_worker_absences_admin_read on public.evo_worker_absences;
create policy evo_worker_absences_admin_read
  on public.evo_worker_absences for select to authenticated
  using ((select private.is_admin()));
revoke all on public.evo_worker_absences from anon, authenticated;
grant select on public.evo_worker_absences to authenticated;

create table if not exists public.evo_worker_absence_monthly_closeouts (
  id uuid primary key default gen_random_uuid(),
  absence_month date not null unique check (absence_month = date_trunc('month', absence_month)::date),
  worker_count integer not null check (worker_count >= 0),
  absence_count integer not null check (absence_count >= 0),
  total_deduction numeric(14,2) not null check (total_deduction >= 0),
  snapshot jsonb not null,
  closeout_source text not null check (closeout_source in ('admin', 'scheduled')),
  closed_by uuid references public.profiles(id) on delete restrict,
  closed_at timestamptz not null default now()
);

alter table public.evo_worker_absence_monthly_closeouts enable row level security;
drop policy if exists evo_worker_absence_monthly_closeouts_admin_read on public.evo_worker_absence_monthly_closeouts;
create policy evo_worker_absence_monthly_closeouts_admin_read
  on public.evo_worker_absence_monthly_closeouts for select to authenticated
  using ((select private.is_admin()));
revoke all on public.evo_worker_absence_monthly_closeouts from anon, authenticated;
grant select on public.evo_worker_absence_monthly_closeouts to authenticated;

create or replace function private.evo_guard_worker_absence_month()
returns trigger
language plpgsql
security definer
set search_path = public, private, auth, pg_temp
as $$
declare
  v_worker uuid;
  v_day date;
  v_month date;
  v_old_month date;
begin
  if tg_op <> 'INSERT' then
    v_old_month := date_trunc('month', old.absence_date)::date;
  end if;
  if tg_op = 'DELETE' then
    v_worker := old.worker_id;
    v_day := old.absence_date;
  else
    v_worker := new.worker_id;
    v_day := new.absence_date;
  end if;
  v_month := date_trunc('month', v_day)::date;

  perform pg_advisory_xact_lock(hashtextextended('evo_worker_absence:' || v_month::text, 0));
  if v_old_month is not null and v_old_month <> v_month then
    perform pg_advisory_xact_lock(hashtextextended('evo_worker_absence:' || v_old_month::text, 0));
  end if;

  if exists (select 1 from public.evo_worker_absence_monthly_closeouts c where c.absence_month = v_month)
     or (v_old_month is not null and exists (
       select 1 from public.evo_worker_absence_monthly_closeouts c where c.absence_month = v_old_month
     )) then
    raise exception 'Ky muaj i mungesave është arkivuar dhe nuk mund të ndryshohet.';
  end if;
  if exists (select 1 from public.evo_worker_payroll_closeouts c where c.payroll_month = v_month)
     or (v_old_month is not null and exists (
       select 1 from public.evo_worker_payroll_closeouts c where c.payroll_month = v_old_month
     )) then
    raise exception 'Paga e këtij muaji është finalizuar; mungesa nuk mund të ndryshohet.';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create or replace function private.evo_apply_worker_absence_deduction()
returns trigger
language plpgsql
security definer
set search_path = public, private, auth, pg_temp
as $$
begin
  new.absence_deduction := coalesce((
    select sum(a.deduction_amount)
    from public.evo_worker_absences a
    where a.worker_id = new.worker_id
      and a.absence_date >= date_trunc('month', new.payroll_month)::date
      and a.absence_date < (date_trunc('month', new.payroll_month) + interval '1 month')::date
      and a.is_voided = false
  ), 0);
  if new.paid_amount > greatest(0::numeric, new.base_amount + new.additions - new.deductions - new.absence_deduction) then
    raise exception 'Pagesa tejkalon pagën neto pas zbritjes së mungesave.';
  end if;
  return new;
end;
$$;

create or replace function private.evo_sync_worker_absence_deduction()
returns trigger
language plpgsql
security definer
set search_path = public, private, auth, pg_temp
as $$
declare
  v_worker uuid;
  v_month date;
  v_old_worker uuid;
  v_old_month date;
begin
  if tg_op <> 'INSERT' then
    v_old_worker := old.worker_id;
    v_old_month := date_trunc('month', old.absence_date)::date;
  end if;
  if tg_op <> 'DELETE' then
    v_worker := new.worker_id;
    v_month := date_trunc('month', new.absence_date)::date;
  else
    v_worker := old.worker_id;
    v_month := date_trunc('month', old.absence_date)::date;
  end if;

  if v_old_worker is not null then
    update public.evo_worker_payroll p
       set absence_deduction = coalesce((
         select sum(a.deduction_amount)
         from public.evo_worker_absences a
         where a.worker_id = v_old_worker
           and date_trunc('month', a.absence_date)::date = v_old_month
           and a.is_voided = false
       ), 0),
       updated_at = now()
     where p.worker_id = v_old_worker and p.payroll_month = v_old_month;
  end if;

  if v_worker is not null and (v_worker is distinct from v_old_worker or v_month is distinct from v_old_month) then
    update public.evo_worker_payroll p
       set absence_deduction = coalesce((
         select sum(a.deduction_amount)
         from public.evo_worker_absences a
         where a.worker_id = v_worker
           and date_trunc('month', a.absence_date)::date = v_month
           and a.is_voided = false
       ), 0),
       updated_at = now()
     where p.worker_id = v_worker and p.payroll_month = v_month;
  elsif v_worker is not null and v_old_worker is null then
    update public.evo_worker_payroll p
       set absence_deduction = coalesce((
         select sum(a.deduction_amount)
         from public.evo_worker_absences a
         where a.worker_id = v_worker
           and date_trunc('month', a.absence_date)::date = v_month
           and a.is_voided = false
       ), 0),
       updated_at = now()
     where p.worker_id = v_worker and p.payroll_month = v_month;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists evo_guard_worker_absence_month on public.evo_worker_absences;
create trigger evo_guard_worker_absence_month
  before insert or update or delete on public.evo_worker_absences
  for each row execute function private.evo_guard_worker_absence_month();

drop trigger if exists evo_sync_worker_absence_deduction on public.evo_worker_absences;
create trigger evo_sync_worker_absence_deduction
  after insert or update or delete on public.evo_worker_absences
  for each row execute function private.evo_sync_worker_absence_deduction();

drop trigger if exists evo_apply_worker_absence_deduction on public.evo_worker_payroll;
create trigger evo_apply_worker_absence_deduction
  before insert or update on public.evo_worker_payroll
  for each row execute function private.evo_apply_worker_absence_deduction();

create or replace function private.evo_guard_worker_absence_archive()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  raise exception 'Arkiva mujore e mungesave është e pandryshueshme.';
end;
$$;

drop trigger if exists evo_guard_worker_absence_archive on public.evo_worker_absence_monthly_closeouts;
create trigger evo_guard_worker_absence_archive
  before update or delete on public.evo_worker_absence_monthly_closeouts
  for each row execute function private.evo_guard_worker_absence_archive();

create or replace function private.evo_finalize_worker_absence_month(
  p_month date,
  p_closed_by uuid,
  p_source text
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth, pg_temp
as $$
declare
  v_month date;
  v_count integer;
  v_workers integer;
  v_total numeric(14,2);
  v_snapshot jsonb;
begin
  if p_month is null then raise exception 'Muaji është i detyrueshëm.'; end if;
  v_month := date_trunc('month', p_month)::date;
  if v_month >= date_trunc('month', (now() at time zone 'Europe/Belgrade')::date)::date then
    raise exception 'Mund të arkivohet vetëm muaji i përfunduar.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('evo_worker_absence:' || v_month::text, 0));
  if exists (select 1 from public.evo_worker_absence_monthly_closeouts c where c.absence_month = v_month) then
    return jsonb_build_object('ok', true, 'already_closed', true, 'absence_month', v_month);
  end if;

  select count(*) filter (where is_voided = false),
         count(distinct worker_id) filter (where is_voided = false),
         coalesce(sum(deduction_amount) filter (where is_voided = false), 0),
         coalesce(jsonb_agg(jsonb_build_object(
           'absence_id', id,
           'worker_id', worker_id,
           'absence_date', absence_date,
           'note', note,
           'deduction_amount', deduction_amount,
           'is_voided', is_voided,
           'created_by', created_by,
           'created_at', created_at,
           'voided_by', voided_by,
           'voided_at', voided_at,
           'void_note', void_note
         ) order by worker_id, absence_date, id), '[]'::jsonb)
    into v_count, v_workers, v_total, v_snapshot
    from public.evo_worker_absences
   where absence_date >= v_month
     and absence_date < (v_month + interval '1 month')::date;

  insert into public.evo_worker_absence_monthly_closeouts
    (absence_month, worker_count, absence_count, total_deduction, snapshot, closeout_source, closed_by)
  values (v_month, v_workers, v_count, v_total, v_snapshot, p_source, p_closed_by);

  return jsonb_build_object(
    'ok', true, 'absence_month', v_month, 'worker_count', v_workers,
    'absence_count', v_count, 'total_deduction', v_total
  );
end;
$$;

create or replace function public.evo_record_worker_absence(
  p_worker_id uuid,
  p_absence_date date,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth, pg_temp
as $$
declare
  v_admin uuid := auth.uid();
  v_id uuid;
begin
  if v_admin is null or not private.is_admin() then
    raise exception 'Vetëm administratori aktiv mund të regjistrojë mungesa.';
  end if;
  if p_worker_id is null or p_absence_date is null then
    raise exception 'Punëtori dhe data e mungesës janë të detyrueshme.';
  end if;
  if p_absence_date > (now() at time zone 'Europe/Belgrade')::date then
    raise exception 'Nuk mund të regjistrohet mungesë për një datë të ardhshme.';
  end if;
  if not exists (select 1 from public.profiles where id = p_worker_id and role = 'worker' and is_active is distinct from false) then
    raise exception 'Punëtori nuk është aktiv ose nuk ekziston.';
  end if;

  insert into public.evo_worker_absences(worker_id, absence_date, note, created_by)
  values (p_worker_id, p_absence_date, nullif(left(trim(coalesce(p_note, '')), 500), ''), v_admin)
  returning id into v_id;

  return jsonb_build_object('ok', true, 'absence_id', v_id, 'deduction_amount', 50.00);
exception
  when unique_violation then
    raise exception 'Kjo mungesë është regjistruar më herët për këtë punëtor.';
end;
$$;

create or replace function public.evo_void_worker_absence(
  p_absence_id uuid,
  p_void_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth, pg_temp
as $$
declare
  v_admin uuid := auth.uid();
  v_count integer;
begin
  if v_admin is null or not private.is_admin() then
    raise exception 'Vetëm administratori aktiv mund të korrigjojë mungesat.';
  end if;
  if p_absence_id is null then raise exception 'Mungesa është e detyrueshme.'; end if;

  update public.evo_worker_absences
     set is_voided = true,
         voided_by = v_admin,
         voided_at = now(),
         void_note = nullif(left(trim(coalesce(p_void_note, '')), 500), '')
   where id = p_absence_id and is_voided = false;
  get diagnostics v_count = row_count;
  if v_count = 0 then raise exception 'Mungesa nuk u gjet ose është korrigjuar më herët.'; end if;

  return jsonb_build_object('ok', true, 'voided', true);
end;
$$;

create or replace function public.evo_finalize_worker_absence_month(p_month date)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth, pg_temp
as $$
declare
  v_admin uuid := auth.uid();
begin
  if v_admin is null or not private.is_admin() then
    raise exception 'Vetëm administratori aktiv mund të arkivojë mungesat mujore.';
  end if;
  if extract(day from (now() at time zone 'Europe/Belgrade')::date) < 5 then
    raise exception 'Arkivimi mujor bëhet nga data 05.';
  end if;
  return private.evo_finalize_worker_absence_month(p_month, v_admin, 'admin');
end;
$$;

create or replace function private.evo_finalize_previous_worker_absence_month_if_due()
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth, pg_temp
as $$
declare
  v_today date := (now() at time zone 'Europe/Belgrade')::date;
  v_month date;
begin
  if extract(day from v_today) < 5 then
    return jsonb_build_object('ok', true, 'skipped', true, 'local_date', v_today);
  end if;
  v_month := date_trunc('month', v_today - interval '1 month')::date;
  return private.evo_finalize_worker_absence_month(v_month, null, 'scheduled');
end;
$$;

revoke all on function public.evo_record_worker_absence(uuid,date,text) from public, anon;
revoke all on function public.evo_void_worker_absence(uuid,text) from public, anon;
revoke all on function public.evo_finalize_worker_absence_month(date) from public, anon;
grant execute on function public.evo_record_worker_absence(uuid,date,text) to authenticated;
grant execute on function public.evo_void_worker_absence(uuid,text) to authenticated;
grant execute on function public.evo_finalize_worker_absence_month(date) to authenticated;
revoke all on function private.evo_guard_worker_absence_month() from public, anon, authenticated;
revoke all on function private.evo_apply_worker_absence_deduction() from public, anon, authenticated;
revoke all on function private.evo_sync_worker_absence_deduction() from public, anon, authenticated;
revoke all on function private.evo_guard_worker_absence_archive() from public, anon, authenticated;
revoke all on function private.evo_finalize_worker_absence_month(date,uuid,text) from public, anon, authenticated;
revoke all on function private.evo_finalize_previous_worker_absence_month_if_due() from public, anon, authenticated;

select cron.unschedule(jobid)
  from cron.job
 where jobname = 'evo-worker-absence-monthly-archive';

select cron.schedule(
  'evo-worker-absence-monthly-archive',
  '5 0 * * *',
  $$select private.evo_finalize_previous_worker_absence_month_if_due();$$
);

commit;
