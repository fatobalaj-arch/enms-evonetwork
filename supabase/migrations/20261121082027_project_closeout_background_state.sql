create table if not exists public.evo_project_closeout_state (
 project_id uuid primary key references public.projects(id) on delete cascade,
 contract_id uuid null,
 status text not null default 'pending' check (status in ('pending','ready','review_needed','error')),
 snapshot jsonb not null default '{}'::jsonb,
 source_revision bigint not null default 1,
 refreshed_revision bigint not null default 0,
 last_source_change_at timestamptz not null default now(),
 refreshed_at timestamptz null,
 last_error text null,
 updated_at timestamptz not null default now()
);
create index if not exists evo_project_closeout_state_status_idx on public.evo_project_closeout_state(status,last_source_change_at);
alter table public.evo_project_closeout_state enable row level security;
drop policy if exists evo_project_closeout_state_admin_all on public.evo_project_closeout_state;
create policy evo_project_closeout_state_admin_all on public.evo_project_closeout_state for all using (private.is_admin()) with check (private.is_admin());

create or replace function public.evo_mark_project_closeout_dirty(p_project_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if p_project_id is null then return; end if;
 insert into public.evo_project_closeout_state(project_id,status,source_revision,last_source_change_at,updated_at)
 values(p_project_id,'pending',1,now(),now())
 on conflict(project_id) do update set status='pending',
 source_revision=public.evo_project_closeout_state.source_revision+1,
 last_source_change_at=now(),last_error=null,updated_at=now();
end $$;

create or replace function public.evo_closeout_mark_project_row()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_project_id uuid;
begin
 if tg_table_name='projects' then
   if tg_op='DELETE' then return old; end if;
   perform public.evo_mark_project_closeout_dirty(new.id);
   return new;
 else
   if tg_op='DELETE' then v_project_id:=old.project_id; else v_project_id:=new.project_id; end if;
   perform public.evo_mark_project_closeout_dirty(v_project_id);
   if tg_op='UPDATE' and old.project_id is distinct from new.project_id then perform public.evo_mark_project_closeout_dirty(old.project_id); end if;
   if tg_op='DELETE' then return old; else return new; end if;
 end if;
end $$;

drop trigger if exists evo_projects_closeout_dirty on public.projects;
create trigger evo_projects_closeout_dirty after insert or update of status,contract_id,closed_at on public.projects for each row execute function public.evo_closeout_mark_project_row();
drop trigger if exists evo_gpon_reports_closeout_dirty on public.evo_gpon_reports;
create trigger evo_gpon_reports_closeout_dirty after insert or update or delete on public.evo_gpon_reports for each row execute function public.evo_closeout_mark_project_row();
drop trigger if exists evo_installation_batches_closeout_dirty on public.evo_installation_batches;
create trigger evo_installation_batches_closeout_dirty after insert or update or delete on public.evo_installation_batches for each row execute function public.evo_closeout_mark_project_row();
drop trigger if exists evo_priority_tasks_closeout_dirty on public.evo_priority_tasks;
create trigger evo_priority_tasks_closeout_dirty after insert or update or delete on public.evo_priority_tasks for each row execute function public.evo_closeout_mark_project_row();

insert into public.evo_project_closeout_state(project_id,contract_id,status)
select id,contract_id,'pending' from public.projects where closed_at is null and coalesce(status,'active')='active'
on conflict(project_id) do update set status='pending',contract_id=excluded.contract_id,updated_at=now();

revoke all on function public.evo_mark_project_closeout_dirty(uuid) from public, anon, authenticated;
revoke all on function public.evo_closeout_mark_project_row() from public, anon, authenticated;

