-- EVO: administrator-only monthly payroll finalization with immutable history.
begin;

create table if not exists public.evo_worker_payroll_closeouts (
  id uuid primary key default gen_random_uuid(),
  payroll_month date not null unique check (payroll_month = date_trunc('month', payroll_month)::date),
  worker_count integer not null check (worker_count > 0),
  total_amount numeric(14,2) not null check (total_amount >= 0),
  paid_amount numeric(14,2) not null check (paid_amount >= 0),
  paid_on date not null,
  closed_by uuid not null references public.profiles(id) on delete restrict,
  closed_at timestamptz not null default now(),
  notes text,
  payroll_snapshot jsonb not null
);

alter table public.evo_worker_payroll_closeouts enable row level security;
drop policy if exists evo_worker_payroll_closeouts_admin_read on public.evo_worker_payroll_closeouts;
create policy evo_worker_payroll_closeouts_admin_read
  on public.evo_worker_payroll_closeouts for select to authenticated
  using ((select private.is_admin()));
grant select on public.evo_worker_payroll_closeouts to authenticated;

create or replace function private.evo_guard_finalized_worker_payroll()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_month date;
  v_old_month date;
begin
  v_month := case when tg_op = 'DELETE' then old.payroll_month else new.payroll_month end;
  v_old_month := case when tg_op = 'INSERT' then null else old.payroll_month end;
  -- Serialize payroll writes with month finalization to prevent a concurrent insert/update race.
  perform pg_advisory_xact_lock(hashtextextended('evo_worker_payroll:' || lock_month::text, 0))
    from (select distinct unnest(array[v_month, v_old_month]) as lock_month order by lock_month) locked_months
    where lock_month is not null;
  if exists (select 1 from public.evo_worker_payroll_closeouts c where c.payroll_month = v_month) then
    raise exception 'Ky muaj i pagave është përfunduar dhe ruhet vetëm në histori.';
  end if;
  if tg_op = 'UPDATE' and old.payroll_month is distinct from new.payroll_month
     and exists (select 1 from public.evo_worker_payroll_closeouts c where c.payroll_month = old.payroll_month) then
    raise exception 'Nuk lejohet zhvendosja e pagës nga një muaj i përfunduar.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists evo_guard_finalized_worker_payroll on public.evo_worker_payroll;
create trigger evo_guard_finalized_worker_payroll
  before insert or update or delete on public.evo_worker_payroll
  for each row execute function private.evo_guard_finalized_worker_payroll();

create or replace function public.evo_finalize_monthly_payroll(
  p_month date,
  p_paid_on date default current_date,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_admin uuid := auth.uid();
  v_month date;
  v_count integer;
  v_total numeric(14,2);
  v_snapshot jsonb;
begin
  if v_admin is null or not private.is_admin() then
    raise exception 'Vetëm administratori aktiv mund ta përfundojë muajin e pagave.';
  end if;
  if p_month is null then raise exception 'Muaji është i detyrueshëm.'; end if;
  v_month := date_trunc('month', p_month)::date;
  -- The same month lock is acquired by the payroll-row trigger before every write.
  perform pg_advisory_xact_lock(hashtextextended('evo_worker_payroll:' || v_month::text, 0));
  if exists (select 1 from public.evo_worker_payroll_closeouts where payroll_month = v_month) then
    raise exception 'Ky muaj është përfunduar më herët.';
  end if;

  perform 1 from public.evo_worker_payroll
    where payroll_month = v_month
    order by worker_id
    for update;
  select count(*), coalesce(sum(total_amount), 0),
         coalesce(jsonb_agg(jsonb_build_object(
           'worker_id', worker_id, 'base_amount', base_amount,
           'additions', additions, 'deductions', deductions,
           'total_amount', total_amount, 'paid_amount', paid_amount,
           'paid_on', coalesce(p_paid_on, paid_on, current_date), 'notes', notes
         ) order by worker_id), '[]'::jsonb)
    into v_count, v_total, v_snapshot
    from public.evo_worker_payroll
    where payroll_month = v_month;
  if v_count = 0 then raise exception 'Nuk ka paga për muajin e zgjedhur.'; end if;
  if exists (select 1 from public.evo_worker_payroll
             where payroll_month = v_month and paid_amount < total_amount) then
    raise exception 'Nuk mund të përfundohet muaji: ka paga ende të pashpërndara.';
  end if;

  update public.evo_worker_payroll
    set paid_on = coalesce(p_paid_on, paid_on, current_date),
        updated_at = now()
    where payroll_month = v_month;

  insert into public.evo_worker_payroll_closeouts
    (payroll_month, worker_count, total_amount, paid_amount, paid_on, closed_by, notes, payroll_snapshot)
  values
    (v_month, v_count, v_total, v_total, coalesce(p_paid_on, current_date), v_admin,
     nullif(left(trim(coalesce(p_notes, '')), 1000), ''), v_snapshot);

  return jsonb_build_object('ok', true, 'payroll_month', v_month,
    'worker_count', v_count, 'total_amount', v_total, 'paid_amount', v_total);
end;
$$;

revoke all on function public.evo_finalize_monthly_payroll(date,date,text) from public, anon;
grant execute on function public.evo_finalize_monthly_payroll(date,date,text) to authenticated;
revoke all on function private.evo_guard_finalized_worker_payroll() from public, anon, authenticated;

commit;
