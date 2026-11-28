create or replace function public.evo_closeout_mark_work_report()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_project_id uuid; v_report_id uuid;
begin
 if tg_table_name='work_reports' then
  if tg_op='DELETE' then perform public.evo_mark_project_closeout_dirty(old.project_id); return old; end if;
  perform public.evo_mark_project_closeout_dirty(new.project_id);
  if tg_op='UPDATE' and old.project_id is distinct from new.project_id then perform public.evo_mark_project_closeout_dirty(old.project_id); end if;
  return new;
 end if;
 v_report_id:=case when tg_op='DELETE' then old.report_id else new.report_id end;
 select project_id into v_project_id from public.work_reports where id=v_report_id;
 perform public.evo_mark_project_closeout_dirty(v_project_id);
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
drop trigger if exists evo_work_reports_closeout_dirty on public.work_reports;
create trigger evo_work_reports_closeout_dirty after insert or update or delete on public.work_reports for each row execute function public.evo_closeout_mark_work_report();
drop trigger if exists evo_work_report_items_closeout_dirty on public.work_report_items;
create trigger evo_work_report_items_closeout_dirty after insert or update or delete on public.work_report_items for each row execute function public.evo_closeout_mark_work_report();

create or replace function public.evo_closeout_mark_project_entry()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if tg_op='DELETE' then perform public.evo_mark_project_closeout_dirty(old.project_id); return old; end if;
 perform public.evo_mark_project_closeout_dirty(new.project_id);
 if tg_op='UPDATE' and old.project_id is distinct from new.project_id then perform public.evo_mark_project_closeout_dirty(old.project_id); end if;
 return new;
end $$;
drop trigger if exists evo_project_work_entries_closeout_dirty on public.project_work_entries;
create trigger evo_project_work_entries_closeout_dirty after insert or update or delete on public.project_work_entries for each row execute function public.evo_closeout_mark_project_entry();

create or replace function public.evo_closeout_mark_gpon_item()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_report_id uuid; v_project_id uuid;
begin
 v_report_id:=case when tg_op='DELETE' then old.report_id else new.report_id end;
 select project_id into v_project_id from public.evo_gpon_reports where id=v_report_id;
 perform public.evo_mark_project_closeout_dirty(v_project_id);
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
drop trigger if exists evo_gpon_report_items_closeout_dirty on public.evo_gpon_report_items;
create trigger evo_gpon_report_items_closeout_dirty after insert or update or delete on public.evo_gpon_report_items for each row execute function public.evo_closeout_mark_gpon_item();

revoke all on function public.evo_closeout_mark_work_report() from public,anon,authenticated;
revoke all on function public.evo_closeout_mark_project_entry() from public,anon,authenticated;
revoke all on function public.evo_closeout_mark_gpon_item() from public,anon,authenticated;

