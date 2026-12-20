-- Keep intervention tickets under the dedicated Intervenimet project,
-- while saving the worker's completed work report under the selected active project.
do $$
declare
  v_definition text;
  v_old text := $old$
  if v_task.project_id is distinct from p_project_id then
    raise exception 'Projekti i raportit nuk përputhet me projektin e intervenimit.';
  end if;
$old$;
  v_new text := $new$
  if v_task.project_id is distinct from (
    select id from public.projects
    where name = 'Intervenimet' and status = 'active'
    order by created_at desc
    limit 1
  ) then
    raise exception 'Intervenimi duhet të mbetet në projektin "Intervenimet".';
  end if;
$new$;
begin
  v_definition := pg_get_functiondef(
    'public.evo_complete_intervention_report(uuid,uuid,uuid,text,jsonb)'::regprocedure
  );
  if position(v_new in v_definition) > 0 then
    return;
  end if;
  if position(v_old in v_definition) = 0 then
    raise exception 'Expected intervention project guard was not found; migration stopped without changing the function.';
  end if;
  execute replace(v_definition, v_old, v_new);
end
$$;
