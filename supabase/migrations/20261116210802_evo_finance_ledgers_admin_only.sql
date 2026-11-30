
create table if not exists public.evo_project_finance (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete restrict,
 contract_gross numeric(14,2) not null default 0 check (contract_gross >= 0),
 deduction_1_18 numeric(14,2) generated always as (round(contract_gross * 0.0118, 2)) stored,
 agreement_20 numeric(14,2) generated always as (round(contract_gross * 0.20, 2)) stored,
 net_amount numeric(14,2) generated always as (round(contract_gross - (contract_gross * 0.0118) - (contract_gross * 0.20), 2)) stored,
 notes text,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(project_id)
);
create table if not exists public.evo_project_payments (
 id uuid primary key default gen_random_uuid(),
 project_finance_id uuid not null references public.evo_project_finance(id) on delete restrict,
 amount numeric(14,2) not null check(amount > 0),
 paid_on date not null default current_date,
 reference text,
 notes text,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
create table if not exists public.evo_operating_expenses (
 id uuid primary key default gen_random_uuid(),
 expense_date date not null default current_date,
 description text not null check(length(trim(description)) between 2 and 500),
 amount numeric(14,2) not null check(amount > 0),
 category text,
 notes text,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.evo_worker_payroll (
 id uuid primary key default gen_random_uuid(),
 worker_id uuid not null references public.profiles(id) on delete restrict,
 payroll_month date not null,
 base_amount numeric(14,2) not null default 0 check(base_amount >= 0),
 additions numeric(14,2) not null default 0 check(additions >= 0),
 deductions numeric(14,2) not null default 0 check(deductions >= 0),
 total_amount numeric(14,2) generated always as (round(base_amount + additions - deductions,2)) stored,
 paid_amount numeric(14,2) not null default 0 check(paid_amount >= 0),
 paid_on date,
 notes text,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(worker_id,payroll_month),
 check(paid_amount <= base_amount + additions - deductions)
);
create table if not exists public.evo_intervention_finance (
 id uuid primary key default gen_random_uuid(),
 priority_task_id uuid not null unique references public.evo_priority_tasks(id) on delete restrict,
 worker_id uuid references public.profiles(id) on delete restrict,
 closed_at timestamptz not null default now(),
 total_amount numeric(14,2) not null default 0 check(total_amount >= 0),
 created_at timestamptz not null default now()
);
create table if not exists public.evo_intervention_finance_items (
 id uuid primary key default gen_random_uuid(),
 intervention_finance_id uuid not null references public.evo_intervention_finance(id) on delete cascade,
 position_id uuid not null references public.work_positions(id) on delete restrict,
 quantity numeric(14,3) not null check(quantity > 0),
 unit text not null,
 unit_price numeric(14,4) not null check(unit_price >= 0),
 line_total numeric(14,2) generated always as (round(quantity * unit_price,2)) stored,
 created_at timestamptz not null default now(),
 unique(intervention_finance_id,position_id)
);
alter table public.evo_project_finance enable row level security;
alter table public.evo_project_payments enable row level security;
alter table public.evo_operating_expenses enable row level security;
alter table public.evo_worker_payroll enable row level security;
alter table public.evo_intervention_finance enable row level security;
alter table public.evo_intervention_finance_items enable row level security;
do $$
declare t text;
begin
 foreach t in array array['evo_project_finance','evo_project_payments','evo_operating_expenses','evo_worker_payroll','evo_intervention_finance','evo_intervention_finance_items'] loop
  execute format('drop policy if exists %I on public.%I',t||'_admin_all',t);
  execute format('create policy %I on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))',t||'_admin_all',t);
  execute format('revoke all on public.%I from anon, authenticated',t);
  execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 end loop;
end $$;
create index if not exists evo_project_payments_finance_date_idx on public.evo_project_payments(project_finance_id,paid_on);
create index if not exists evo_operating_expenses_date_idx on public.evo_operating_expenses(expense_date);
create index if not exists evo_worker_payroll_month_idx on public.evo_worker_payroll(payroll_month,worker_id);

