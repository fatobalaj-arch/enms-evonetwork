-- When a fixed salary changes, refresh only untouched future payroll rows.
create or replace function public.evo_save_monthly_payroll(
 p_worker_id uuid,p_month date,p_base_amount numeric,p_additions numeric default 0,
 p_deductions numeric default 0,p_paid_amount numeric default 0,p_paid_on date default null,p_notes text default null
)
returns jsonb language plpgsql security definer
set search_path=public,private,auth
as $$
declare
 v_admin uuid:=auth.uid();
 v_month date:=date_trunc('month',p_month)::date;
 v_total numeric(14,2);
begin
 if v_admin is null or not private.is_admin() then raise exception 'Vetëm administratori aktiv mund të ndryshojë pagat.'; end if;
 if p_month is null or p_worker_id is null then raise exception 'Punëtori dhe muaji janë të detyrueshëm.'; end if;
 if not exists(select 1 from public.profiles where id=p_worker_id and role='worker' and is_active is true) then
  raise exception 'Punëtori nuk është aktiv ose nuk ekziston.';
 end if;
 if p_base_amount is null or p_base_amount<0 or coalesce(p_additions,0)<0 or coalesce(p_deductions,0)<0 or coalesce(p_paid_amount,0)<0 then
  raise exception 'Vlerat e pagës duhet të jenë zero ose pozitive.';
 end if;
 v_total:=round(p_base_amount+coalesce(p_additions,0)-coalesce(p_deductions,0),2);
 if coalesce(p_deductions,0)>p_base_amount+coalesce(p_additions,0) then raise exception 'Zbritjet nuk mund të tejkalojnë pagën bazë dhe shtesat.'; end if;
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