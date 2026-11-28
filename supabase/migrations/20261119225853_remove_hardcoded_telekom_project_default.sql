begin;
drop trigger if exists evo_projects_attach_telekom_contract on public.projects;
drop function if exists public.evo_attach_default_telekom_contract();
commit;
