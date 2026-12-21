-- EVO: recurring fixed monthly salaries with effective-dated history.
-- Existing November payroll amounts become the initial fixed salaries.
begin;

create table if not exists public.evo_worker_salary_settings (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.profiles(id) on delete restrict,
  base_amount numeric(14,2) not null check (base_amount >= 0),
  effective_from date not null,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint evo_worker_salary_settings_worker_effective_key unique (worker_id, effective_from)
);

create index if not exists evo_worker_salary_settings_worker_effective_idx
  on public.evo_worker_salary_settings (worker_id, effective_from desc);

alter table public.evo_worker_salary_settings enable row level security;
drop policy if exists evo_worker_salary_settings_admin_all on public.evo_worker_salary_settings;
create policy evo_worker_salary_settings_admin_all
  on public.evo_worker_salary_settings
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- Seed only from the latest existing payroll row per worker; do not invent a salary
-- for workers without an existing payroll record (e.g. Pirat).
insert into public.evo_worker_salary_settings
  (worker_id, base_amount, effective_from, created_by)
select distinct on (w.worker_id)
  w.worker_id, w.base_amount, w.payroll_month, w.created_by
from public.evo_worker_payroll w
join public.profiles p on p.id = w.worker_id
where p.role = 'worker'
order by w.worker_id, w.payroll_month desc
on conflict (worker_id, effective_from) do nothing;

create or replace function public.evo_ensure_monthly_payroll(p_month date)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_admin uuid := auth.uid();
  v_month date := date_trunc('month', p_month)::date;
  v_inserted integer := 0;
begin
  if v_admin is null or not private.is_admin() then
    raise exception 'Vetëm administratori aktiv mund të gjenerojë pagat.';
  end if;
  if p_month is null then
    raise exception 'Muaji është i detyrueshëm.';
  end if;

  insert into public.evo_worker_payroll
    (worker_id, payroll_month, base_amount, additions, deductions, paid_amount, created_by, updated_at)
  select p.id, v_month, s.base_amount, 0, 0, 0, v_admin, now()
  from public.profiles p
  join lateral (
    select ss.base_amount
    from public.evo_worker_salary_settings ss
    where ss.worker_id = p.id and ss.effective_from <= v_month
    order by ss.effective_from desc
    limit 1
  ) s on true
  where p.role = 'worker' and p.is_active is true
  on conflict (worker_id, payroll_month) do nothing;

  get diagnostics v_inserted = row_count;
  return jsonb_build_object('ok', true, 'payroll_month', v_month, 'created_rows', v_inserted);
end;
$$;

create or replace function public.evo_save_monthly_payroll(
  p_worker_id uuid,
  p_month date,
  p_base_amount numeric,
  p_additions numeric default 0,
  p_deductions numeric default 0,
  p_paid_amount numeric default 0,
  p_paid_on date default null,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, auth
as $$
declare
  v_admin uuid := auth.uid();
  v_month date := date_trunc('month', p_month)::date;
  v_total numeric(14,2);
begin
  if v_admin is null or not private.is_admin() then
    raise exception 'Vetëm administratori aktiv mund të ndryshojë pagat.';
  end if;
  if p_month is null or p_worker_id is null then
    raise exception 'Punëtori dhe muaji janë të detyrueshëm.';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = p_worker_id and role = 'worker' and is_active is true
  ) then
    raise exception 'Punëtori nuk është aktiv ose nuk ekziston.';
  end if;
  if p_base_amount is null or p_base_amount < 0
     or coalesce(p_additions, 0) < 0
     or coalesce(p_deductions, 0) < 0
     or coalesce(p_paid_amount, 0) < 0 then
    raise exception 'Vlerat e pagës duhet të jenë zero ose pozitive.';
  end if;

  v_total := round(p_base_amount + coalesce(p_additions, 0) - coalesce(p_deductions, 0), 2);
  if coalesce(p_deductions, 0) > p_base_amount + coalesce(p_additions, 0) then
    raise exception 'Zbritjet nuk mund të tejkalojnë pagën bazë dhe shtesat.';
  end if;
  if coalesce(p_paid_amount, 0) > v_total then
    raise exception 'Pagesa nuk mund të jetë më e madhe se paga totale.';
  end if;

  insert into public.evo_worker_salary_settings
    (worker_id, base_amount, effective_from, created_by, updated_at)
  values (p_worker_id, p_base_amount, v_month, v_admin, now())
  on conflict (worker_id, effective_from)
  do update set base_amount = excluded.base_amount, updated_at = now();

  insert into public.evo_worker_payroll
    (worker_id, payroll_month, base_amount, additions, deductions, paid_amount, paid_on, notes, created_by, updated_at)
  values (
    p_worker_id, v_month, p_base_amount, coalesce(p_additions, 0),
    coalesce(p_deductions, 0), coalesce(p_paid_amount, 0), p_paid_on,
    nullif(left(trim(coalesce(p_notes, '')), 1000), ''), v_admin, now()
  )
  on conflict (worker_id, payroll_month)
  do update set
    base_amount = excluded.base_amount,
    additions = excluded.additions,
    deductions = excluded.deductions,
    paid_amount = excluded.paid_amount,
    paid_on = excluded.paid_on,
    notes = excluded.notes,
    updated_at = now();

  return jsonb_build_object('ok', true, 'worker_id', p_worker_id, 'payroll_month', v_month, 'total_amount', v_total);
end;
$$;

revoke all on function public.evo_ensure_monthly_payroll(date) from public, anon;
revoke all on function public.evo_save_monthly_payroll(uuid,date,numeric,numeric,numeric,numeric,date,text) from public, anon;
grant execute on function public.evo_ensure_monthly_payroll(date) to authenticated;
grant execute on function public.evo_save_monthly_payroll(uuid,date,numeric,numeric,numeric,numeric,date,text) to authenticated;

commit;
