-- EVO: audited monthly payroll closeout.
-- Finalization records the full disbursement in the existing payroll rows and
-- stores an immutable month snapshot for administrative history.
begin;

create table if not exists public.evo_worker_payroll_closeouts (
  id uuid primary key default gen_random_uuid(),
  payroll_month date not null unique,
  worker_count integer not null check (worker_count > 0),
  total_amount numeric(14,2) not null check (total_amount >= 0),
  paid_before_amount numeric(14,2) not null check (paid_before_amount >= 0),
  finalized_by uuid not null references public.profiles(id) on delete restrict,
  finalized_at timestamptz not null default now(),
  payment_date date not null,
  payroll_snapshot jsonb not null,
  notes text
);

create index if not exists evo_worker_payroll_closeouts_month_idx
  on public.evo_worker_payroll_closeouts (payroll_month desc);

alter table public.evo_worker_payroll_closeouts enable row level security;
grant select on public.evo_worker_payroll_closeouts to authenticated;

create or replace function public.evo_guard_finalized_payroll()
returns trigger
language plpgsql
security definer
set search_path = public
as $
declare
  v_month date;
begin
  if TG_OP = 'UPDATE' and exists (
    select 1 from public.evo_worker_payroll_closeouts
    where payroll_month in (
      date_trunc('month', OLD.payroll_month)::date,
      date_trunc('month', NEW.payroll_month)::date
    )
  ) then
    raise exception 'Ky muaj i pagave është përfunduar dhe nuk mund të ndryshohet. Kërkohet korrigjim administrativ i audituar.';
  end if;

  v_month := date_trunc('month',
    case when TG_OP = 'DELETE' then OLD.payroll_month else NEW.payroll_month end
  )::date;

  if exists (
    select 1 from public.evo_worker_payroll_closeouts
    where payroll_month = v_month
  ) then
    raise exception 'Ky muaj i pagave është përfunduar dhe nuk mund të ndryshohet. Kërkohet korrigjim administrativ i audituar.';
  end if;

  if TG_OP = 'DELETE' then return OLD; end if;
  return NEW;
end;
$;

drop trigger if exists evo_guard_finalized_payroll on public.evo_worker_payroll;
create trigger evo_guard_finalized_payroll
before insert or update or delete on public.evo_worker_payroll
for each row execute function public.evo_guard_finalized_payroll();

revoke all on function public.evo_guard_finalized_payroll() from public, anon, authenticated;

drop policy if exists evo_worker_payroll_closeouts_admin_read on public.evo_worker_payroll_closeouts;
create policy evo_worker_payroll_closeouts_admin_read
  on public.evo_worker_payroll_closeouts
  for select to authenticated
  using ((select private.is_admin()));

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
  v_payment_date date := coalesce(p_paid_on, current_date);
  v_count integer := 0;
  v_total numeric(14,2) := 0;
  v_paid_before numeric(14,2) := 0;
  v_snapshot jsonb;
  v_closeout_id uuid;
begin
  if v_admin is null or not private.is_admin() then
    raise exception 'Vetëm administratori aktiv mund ta përfundojë listën e pagave.';
  end if;
  if p_month is null then
    raise exception 'Muaji është i detyrueshëm.';
  end if;

  v_month := date_trunc('month', p_month)::date;

  if exists (
    select 1 from public.evo_worker_payroll_closeouts
    where payroll_month = v_month
  ) then
    raise exception 'Pagat e këtij muaji janë përfunduar më herët.';
  end if;

  -- Serialize closeout against edits to this month's payroll rows.
  perform 1
  from public.evo_worker_payroll
  where payroll_month = v_month
  for update;

  select count(*),
         coalesce(sum(total_amount), 0),
         coalesce(sum(paid_amount), 0)
    into v_count, v_total, v_paid_before
  from public.evo_worker_payroll
  where payroll_month = v_month;

  if v_count = 0 then
    raise exception 'Nuk ka paga të regjistruara për këtë muaj.';
  end if;

  if exists (
    select 1 from public.evo_worker_payroll
    where payroll_month = v_month
      and (total_amount is null or total_amount < 0 or paid_amount < 0 or paid_amount > total_amount)
  ) then
    raise exception 'Ka paga me vlera të pavlefshme. Korrigjoji para përfundimit.';
  end if;

  update public.evo_worker_payroll
  set paid_amount = total_amount,
      paid_on = coalesce(paid_on, v_payment_date),
      updated_at = now()
  where payroll_month = v_month;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'worker_id', worker_id,
      'payroll_month', payroll_month,
      'base_amount', base_amount,
      'additions', additions,
      'deductions', deductions,
      'total_amount', total_amount,
      'paid_amount', paid_amount,
      'paid_on', paid_on,
      'notes', notes
    ) order by worker_id
  ), '[]'::jsonb)
  into v_snapshot
  from public.evo_worker_payroll
  where payroll_month = v_month;

  insert into public.evo_worker_payroll_closeouts
    (payroll_month, worker_count, total_amount, paid_before_amount,
     finalized_by, payment_date, payroll_snapshot, notes)
  values
    (v_month, v_count, v_total, v_paid_before, v_admin, v_payment_date,
     v_snapshot, nullif(left(trim(coalesce(p_notes, '')), 1000), ''))
  returning id into v_closeout_id;

  return jsonb_build_object(
    'ok', true,
    'closeout_id', v_closeout_id,
    'payroll_month', v_month,
    'worker_count', v_count,
    'total_amount', v_total,
    'paid_before_amount', v_paid_before,
    'remaining_amount_closed', round(v_total - v_paid_before, 2),
    'payment_date', v_payment_date
  );
end;
$$;

revoke all on function public.evo_finalize_monthly_payroll(date,date,text) from public, anon;
grant execute on function public.evo_finalize_monthly_payroll(date,date,text) to authenticated;

commit;
