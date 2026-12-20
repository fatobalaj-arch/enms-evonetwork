
create or replace function public.evo_ensure_monthly_payroll(p_month date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_admin uuid:=auth.uid();
 v_month date;
 v_inserted integer:=0;
 v_missing text;
begin
 if v_admin is null or not private.is_admin() then raise exception 'Vetëm administratori aktiv mund të gjenerojë pagat.'; end if;
 if p_month is null then raise exception 'Muaji është i detyrueshëm.'; end if;
 v_month:=date_trunc('month',p_month)::date;
 select string_agg(p.full_name,', ' order by p.full_name) into v_missing
 from public.profiles p
 join public.evo_annual_leave_settings es on es.worker_id=p.id
 where p.role='worker' and p.is_active is true
   and v_month>=date_trunc('month',es.employment_start_date)::date
   and not exists(select 1 from public.evo_worker_salary_settings ss
     where ss.worker_id=p.id and ss.effective_from<=v_month);
 if v_missing is not null then
  raise exception 'Pagat nuk u gjeneruan. Mungon paga bazë për: %.',v_missing;
 end if;
 insert into public.evo_worker_payroll(worker_id,payroll_month,base_amount,additions,deductions,paid_amount,created_by,updated_at)
 select p.id,v_month,s.base_amount,0,0,0,v_admin,now()
 from public.profiles p
 join public.evo_annual_leave_settings es on es.worker_id=p.id
 join lateral(select ss.base_amount from public.evo_worker_salary_settings ss
   where ss.worker_id=p.id and ss.effective_from<=v_month order by ss.effective_from desc limit 1) s on true
 where p.role='worker' and p.is_active is true
   and v_month>=date_trunc('month',es.employment_start_date)::date
 on conflict(worker_id,payroll_month) do nothing;
 get diagnostics v_inserted=row_count;
 return jsonb_build_object('ok',true,'payroll_month',v_month,'created_rows',v_inserted);
end;
$$;

create or replace function public.evo_finalize_monthly_payroll(
 p_month date,p_paid_on date default current_date,p_notes text default null
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_admin uuid:=auth.uid();
 v_month date;
 v_count integer;
 v_total numeric(14,2);
 v_snapshot jsonb;
 v_missing text;
begin
 if v_admin is null or not private.is_admin() then
  raise exception 'Vetëm administratori aktiv mund ta përfundojë muajin e pagave.';
 end if;
 if p_month is null then raise exception 'Muaji është i detyrueshëm.'; end if;
 v_month:=date_trunc('month',p_month)::date;
 perform pg_advisory_xact_lock(hashtextextended('evo_worker_payroll:'||v_month::text,0));
 if exists(select 1 from public.evo_worker_payroll_closeouts where payroll_month=v_month) then
  raise exception 'Ky muaj është përfunduar më herët.';
 end if;
 select string_agg(p.full_name,', ' order by p.full_name) into v_missing
 from public.profiles p join public.evo_annual_leave_settings es on es.worker_id=p.id
 where p.role='worker' and p.is_active is true
  and v_month>=date_trunc('month',es.employment_start_date)::date
  and (not exists(select 1 from public.evo_worker_salary_settings ss where ss.worker_id=p.id and ss.effective_from<=v_month)
   or not exists(select 1 from public.evo_worker_payroll w where w.worker_id=p.id and w.payroll_month=v_month));
 if v_missing is not null then
  raise exception 'Muaji nuk mund të mbyllet. Mungojnë konfigurimi ose regjistrimet e pagës për: %.',v_missing;
 end if;
 perform 1 from public.evo_worker_payroll where payroll_month=v_month order by worker_id for update;
 select count(*),coalesce(sum(total_amount),0),
  coalesce(jsonb_agg(jsonb_build_object('worker_id',worker_id,'base_amount',base_amount,
   'additions',additions,'deductions',deductions,'total_amount',total_amount,
   'paid_amount',paid_amount,'paid_on',coalesce(p_paid_on,paid_on,current_date),'notes',notes)
   order by worker_id),'[]'::jsonb)
 into v_count,v_total,v_snapshot
 from public.evo_worker_payroll where payroll_month=v_month;
 if v_count=0 then raise exception 'Nuk ka paga për muajin e zgjedhur.'; end if;
 if exists(select 1 from public.evo_worker_payroll where payroll_month=v_month and paid_amount<total_amount) then
  raise exception 'Nuk mund të përfundohet muaji: ka paga ende të pashpërndara.';
 end if;
 update public.evo_worker_payroll set paid_on=coalesce(p_paid_on,paid_on,current_date),updated_at=now()
 where payroll_month=v_month;
 insert into public.evo_worker_payroll_closeouts(payroll_month,worker_count,total_amount,paid_amount,paid_on,closed_by,notes,payroll_snapshot)
 values(v_month,v_count,v_total,v_total,coalesce(p_paid_on,current_date),v_admin,
  nullif(left(trim(coalesce(p_notes,'')),1000),''),v_snapshot);
 return jsonb_build_object('ok',true,'payroll_month',v_month,'worker_count',v_count,'total_amount',v_total,'paid_amount',v_total);
end;
$$;
