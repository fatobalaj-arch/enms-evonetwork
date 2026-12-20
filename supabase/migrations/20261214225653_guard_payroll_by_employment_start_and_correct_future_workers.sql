
create table if not exists public.evo_worker_payroll_correction_audit (
 id uuid primary key default gen_random_uuid(),
 payroll_id uuid not null,
 worker_id uuid not null,
 payroll_month date not null,
 original_row jsonb not null,
 correction_reason text not null,
 corrected_at timestamptz not null default now(),
 corrected_by uuid
);
alter table public.evo_worker_payroll_correction_audit enable row level security;
revoke all on public.evo_worker_payroll_correction_audit from anon, authenticated;

create or replace function public.evo_guard_payroll_employment_date()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
declare v_start date;
begin
 select s.employment_start_date into v_start
 from public.evo_annual_leave_settings s
 where s.worker_id=new.worker_id;
 if v_start is not null and new.payroll_month < date_trunc('month',v_start)::date then
   raise exception 'Paga nuk mund të krijohet para datës së fillimit të punës (%)',v_start;
 end if;
 return new;
end;
$$;

drop trigger if exists evo_guard_payroll_employment_date on public.evo_worker_payroll;
create trigger evo_guard_payroll_employment_date
before insert or update of worker_id,payroll_month on public.evo_worker_payroll
for each row execute function public.evo_guard_payroll_employment_date();

create or replace function public.evo_ensure_monthly_payroll(p_month date)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
 v_admin uuid:=auth.uid();
 v_month date;
 v_inserted integer:=0;
begin
 if v_admin is null or not private.is_admin() then
   raise exception 'Vetëm administratori aktiv mund të gjenerojë pagat.';
 end if;
 if p_month is null then raise exception 'Muaji është i detyrueshëm.'; end if;
 v_month:=date_trunc('month',p_month)::date;
 insert into public.evo_worker_payroll(worker_id,payroll_month,base_amount,additions,deductions,paid_amount,created_by,updated_at)
 select p.id,v_month,s.base_amount,0,0,0,v_admin,now()
 from public.profiles p
 join public.evo_annual_leave_settings es on es.worker_id=p.id
 join lateral (
   select ss.base_amount from public.evo_worker_salary_settings ss
   where ss.worker_id=p.id and ss.effective_from<=v_month
   order by ss.effective_from desc limit 1
 ) s on true
 where p.role='worker' and p.is_active is true
   and v_month>=date_trunc('month',es.employment_start_date)::date
 on conflict(worker_id,payroll_month) do nothing;
 get diagnostics v_inserted=row_count;
 return jsonb_build_object('ok',true,'payroll_month',v_month,'created_rows',v_inserted);
end;
$$;

create or replace function public.evo_save_monthly_payroll(
 p_worker_id uuid,p_month date,p_base_amount numeric,
 p_additions numeric default 0,p_deductions numeric default 0,
 p_paid_amount numeric default 0,p_paid_on date default null,p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
 v_admin uuid:=auth.uid();
 v_month date;
 v_start date;
 v_total numeric(14,2);
begin
 if v_admin is null or not private.is_admin() then
   raise exception 'Vetëm administratori aktiv mund të ndryshojë pagat.';
 end if;
 if p_month is null or p_worker_id is null then raise exception 'Punëtori dhe muaji janë të detyrueshëm.'; end if;
 v_month:=date_trunc('month',p_month)::date;
 select es.employment_start_date into v_start
 from public.evo_annual_leave_settings es
 join public.profiles p on p.id=es.worker_id
 where es.worker_id=p_worker_id and p.role='worker' and p.is_active is true;
 if v_start is null then raise exception 'Punëtori nuk ka datë të vlefshme të fillimit të punës.'; end if;
 if v_month<date_trunc('month',v_start)::date then
   raise exception 'Paga nuk mund të regjistrohet para fillimit të punës më %.',v_start;
 end if;
 if p_base_amount is null or p_base_amount<0 or coalesce(p_additions,0)<0 or coalesce(p_deductions,0)<0 or coalesce(p_paid_amount,0)<0 then
   raise exception 'Vlerat e pagës duhet të jenë zero ose pozitive.';
 end if;
 v_total:=round(p_base_amount+coalesce(p_additions,0)-coalesce(p_deductions,0),2);
 if coalesce(p_deductions,0)>p_base_amount+coalesce(p_additions,0) then
   raise exception 'Zbritjet nuk mund të tejkalojnë pagën bazë dhe shtesat.';
 end if;
 if coalesce(p_paid_amount,0)>v_total then raise exception 'Pagesa nuk mund të jetë më e madhe se paga totale.'; end if;
 insert into public.evo_worker_salary_settings(worker_id,base_amount,effective_from,created_by,updated_at)
 values(p_worker_id,p_base_amount,v_month,v_admin,now())
 on conflict(worker_id,effective_from) do update set base_amount=excluded.base_amount,updated_at=now();
 insert into public.evo_worker_payroll(worker_id,payroll_month,base_amount,additions,deductions,paid_amount,paid_on,notes,created_by,updated_at)
 values(p_worker_id,v_month,p_base_amount,coalesce(p_additions,0),coalesce(p_deductions,0),coalesce(p_paid_amount,0),p_paid_on,nullif(left(trim(coalesce(p_notes,'')),1000),''),v_admin,now())
 on conflict(worker_id,payroll_month) do update set
  base_amount=excluded.base_amount,additions=excluded.additions,deductions=excluded.deductions,
  paid_amount=excluded.paid_amount,paid_on=excluded.paid_on,notes=excluded.notes,updated_at=now();
 update public.evo_worker_payroll
 set base_amount=p_base_amount,updated_at=now()
 where worker_id=p_worker_id and payroll_month>v_month
   and paid_amount=0 and additions=0 and deductions=0;
 return jsonb_build_object('ok',true,'worker_id',p_worker_id,'payroll_month',v_month,'total_amount',v_total);
end;
$$;

do $$
declare v_count integer;
begin
 insert into public.evo_worker_payroll_correction_audit(payroll_id,worker_id,payroll_month,original_row,correction_reason)
 select w.id,w.worker_id,w.payroll_month,to_jsonb(w),
   'Gabim i gjenerimit: periudha e pagës paraprin datën e punësimit 2027-01-01; pagesa ishte zero.'
 from public.evo_worker_payroll w
 join public.evo_annual_leave_settings es on es.worker_id=w.worker_id
 where w.payroll_month<date_trunc('month',es.employment_start_date)::date
   and w.paid_amount=0 and w.paid_on is null
   and w.additions=0 and w.deductions=0
   and not exists(select 1 from public.evo_worker_payroll_closeouts c where c.payroll_month=w.payroll_month);
 get diagnostics v_count=row_count;
 delete from public.evo_worker_payroll w
 using public.evo_annual_leave_settings es
 where es.worker_id=w.worker_id
   and w.payroll_month<date_trunc('month',es.employment_start_date)::date
   and w.paid_amount=0 and w.paid_on is null
   and w.additions=0 and w.deductions=0
   and not exists(select 1 from public.evo_worker_payroll_closeouts c where c.payroll_month=w.payroll_month);
 update public.evo_worker_salary_settings ss
 set effective_from=date_trunc('month',es.employment_start_date)::date,updated_at=now()
 from public.evo_annual_leave_settings es
 where es.worker_id=ss.worker_id
   and ss.effective_from<date_trunc('month',es.employment_start_date)::date
   and not exists(
     select 1 from public.evo_worker_salary_settings newer
     where newer.worker_id=ss.worker_id
       and newer.effective_from=date_trunc('month',es.employment_start_date)::date
   );
end $$;
