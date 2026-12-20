
create or replace function private.evo_refresh_work_report_calculated_total(p_report_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_status text; v_total numeric(14,2);
begin
 select status into v_status from public.work_reports where id=p_report_id;
 if not found then return; end if;
 if v_status<>'approved' then
  update public.work_reports set calculated_total=null where id=p_report_id and calculated_total is not null;
  return;
 end if;
 select coalesce(sum(be.total_amount),0)::numeric(14,2) into v_total
 from public.evo_billing_entries be
 where be.source_module='work_report' and be.source_record_id=p_report_id
   and be.billing_status='posted';
 update public.work_reports set calculated_total=v_total
 where id=p_report_id and calculated_total is distinct from v_total;
end;
$$;

create or replace function private.evo_refresh_work_report_total_from_billing_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
  if old.source_module='work_report' then
   perform private.evo_refresh_work_report_calculated_total(old.source_record_id);
  end if;
  return old;
 end if;
 if tg_op='UPDATE' and old.source_module='work_report'
    and (old.source_record_id is distinct from new.source_record_id or old.source_module is distinct from new.source_module) then
  perform private.evo_refresh_work_report_calculated_total(old.source_record_id);
 end if;
 if new.source_module='work_report' then
  perform private.evo_refresh_work_report_calculated_total(new.source_record_id);
 end if;
 return new;
end;
$$;

create or replace function private.evo_refresh_work_report_total_from_report_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform private.evo_refresh_work_report_calculated_total(new.id);
 return new;
end;
$$;

drop trigger if exists evo_billing_refresh_work_report_total on public.evo_billing_entries;
create trigger evo_billing_refresh_work_report_total
after insert or update or delete on public.evo_billing_entries
for each row execute function private.evo_refresh_work_report_total_from_billing_trigger();

drop trigger if exists zzz_evo_work_report_refresh_total on public.work_reports;
create trigger zzz_evo_work_report_refresh_total
after insert or update of status on public.work_reports
for each row execute function private.evo_refresh_work_report_total_from_report_trigger();

revoke all on function private.evo_refresh_work_report_calculated_total(uuid) from public,anon,authenticated;
revoke all on function private.evo_refresh_work_report_total_from_billing_trigger() from public,anon,authenticated;
revoke all on function private.evo_refresh_work_report_total_from_report_trigger() from public,anon,authenticated;

update public.work_reports r
set calculated_total=coalesce((
 select sum(be.total_amount)::numeric(14,2)
 from public.evo_billing_entries be
 where be.source_module='work_report' and be.source_record_id=r.id and be.billing_status='posted'
),0)
where r.status='approved'
and r.calculated_total is distinct from coalesce((
 select sum(be.total_amount)::numeric(14,2)
 from public.evo_billing_entries be
 where be.source_module='work_report' and be.source_record_id=r.id and be.billing_status='posted'
),0);
