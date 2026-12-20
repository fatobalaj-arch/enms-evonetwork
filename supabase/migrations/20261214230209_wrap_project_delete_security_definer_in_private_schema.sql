
alter function public.evo_delete_project(uuid) set schema private;
create or replace function public.evo_delete_project(p_project_id uuid)
returns boolean
language sql
security invoker
set search_path=''
as $$
 select private.evo_delete_project(p_project_id);
$$;
grant usage on schema private to authenticated;
grant execute on function private.evo_delete_project(uuid) to authenticated;
revoke all on function private.evo_delete_project(uuid) from public,anon;
grant execute on function public.evo_delete_project(uuid) to authenticated;
revoke execute on function public.evo_delete_project(uuid) from anon,public;
