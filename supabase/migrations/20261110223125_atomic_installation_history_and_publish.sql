create or replace function public.evo_update_installation_status(p_installation_id uuid,p_worker_id uuid,p_status text,p_comment text default '')
returns public.evo_installations
language plpgsql
security definer
set search_path = ''
as $$
declare v_old public.evo_installations; v_new public.evo_installations; v_role text;
begin
 select role into v_role from public.profiles where id=p_worker_id and is_active=true;
 if v_role is distinct from 'worker' then raise exception 'Llogaria e punëtorit nuk është aktive.'; end if;
 if p_status not in ('in_progress','completed','not_possible') then raise exception 'Status i pavlefshëm.'; end if;
 if p_status='not_possible' and coalesce(btrim(p_comment),'')='' then raise exception 'Shkruaj arsyen pse instalimi nuk bëhet.'; end if;
 select * into v_old from public.evo_installations where id=p_installation_id for update;
 if not found or v_old.claimed_by is distinct from p_worker_id then raise exception 'Ky instalim nuk është marrë nga llogaria jote.'; end if;
 if v_old.status not in ('claimed','in_progress') then raise exception 'Instalimi është mbyllur ose statusi nuk lejon ndryshim.'; end if;
 update public.evo_installations set status=p_status,comment=coalesce(p_comment,''),updated_at=now(),
 completed_at=case when p_status in ('completed','not_possible') then now() else null end
 where id=p_installation_id returning * into v_new;
 insert into public.evo_installation_events(installation_id,actor_id,event_type,old_status,new_status,comment)
 values(p_installation_id,p_worker_id,'status_changed',v_old.status,p_status,coalesce(p_comment,''));
 return v_new;
end; $$;

create or replace function public.evo_reopen_installation(p_installation_id uuid,p_admin_id uuid)
returns public.evo_installations
language plpgsql security definer set search_path=''
as $$
declare v_old public.evo_installations; v_new public.evo_installations; v_role text;
begin
 select role into v_role from public.profiles where id=p_admin_id and is_active=true;
 if v_role is distinct from 'admin' then raise exception 'Vetëm drejtori mund të rihapë porosinë.'; end if;
 select * into v_old from public.evo_installations where id=p_installation_id for update;
 if not found then raise exception 'Porosia nuk u gjet.'; end if;
 if v_old.status='available' then raise exception 'Porosia është tashmë e hapur.'; end if;
 update public.evo_installations set status='available',claimed_by=null,claimed_at=null,completed_at=null,comment='',updated_at=now()
 where id=p_installation_id returning * into v_new;
 insert into public.evo_installation_events(installation_id,actor_id,event_type,old_status,new_status)
 values(p_installation_id,p_admin_id,'reopened',v_old.status,'available');
 return v_new;
end; $$;

create or replace function public.evo_publish_installation_batch(p_batch_id uuid,p_admin_id uuid)
returns integer language plpgsql security definer set search_path=''
as $$
declare v_role text; v_now timestamptz:=now(); v_count integer;
begin
 select role into v_role from public.profiles where id=p_admin_id and is_active=true;
 if v_role is distinct from 'admin' then raise exception 'Vetëm drejtori mund të publikojë instalimet.'; end if;
 perform 1 from public.evo_installation_batches where id=p_batch_id for update;
 if not found then raise exception 'Lista nuk u gjet.'; end if;
 update public.evo_installations set published_at=v_now,updated_at=v_now
 where batch_id=p_batch_id and published_at is null;
 get diagnostics v_count=row_count;
 update public.evo_installation_batches set is_published=true,published_at=coalesce(published_at,v_now)
 where id=p_batch_id;
 return v_count;
end; $$;

revoke all on function public.evo_update_installation_status(uuid,uuid,text,text) from public,anon,authenticated;
revoke all on function public.evo_reopen_installation(uuid,uuid) from public,anon,authenticated;
revoke all on function public.evo_publish_installation_batch(uuid,uuid) from public,anon,authenticated;
grant execute on function public.evo_update_installation_status(uuid,uuid,text,text) to service_role;
grant execute on function public.evo_reopen_installation(uuid,uuid) to service_role;
grant execute on function public.evo_publish_installation_batch(uuid,uuid) to service_role;
