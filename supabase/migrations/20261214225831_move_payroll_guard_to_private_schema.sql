
create or replace function private.evo_guard_payroll_employment_date()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_start date;
begin
 select s.employment_start_date into v_start
 from public.evo_annual_leave_settings s where s.worker_id=new.worker_id;
 if v_start is not null and new.payroll_month<date_trunc('month',v_start)::date then
  raise exception 'Paga nuk mund të krijohet para datës së fillimit të punës (%)',v_start;
 end if;
 return new;
end;
$$;
drop trigger if exists evo_guard_payroll_employment_date on public.evo_worker_payroll;
create trigger evo_guard_payroll_employment_date
before insert or update of worker_id,payroll_month on public.evo_worker_payroll
for each row execute function private.evo_guard_payroll_employment_date();
drop function if exists public.evo_guard_payroll_employment_date();
