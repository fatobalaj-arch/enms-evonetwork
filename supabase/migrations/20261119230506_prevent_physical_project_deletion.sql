begin;
create or replace function public.evo_prevent_project_physical_delete()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  raise exception 'Projektet nuk fshihen fizikisht. Përdor arkivimin për të ruajtur historikun dhe lidhjet financiare.';
end;
$function$;
revoke all on function public.evo_prevent_project_physical_delete() from public, anon, authenticated;
create trigger evo_prevent_project_physical_delete
before delete on public.projects
for each row execute function public.evo_prevent_project_physical_delete();
commit;
