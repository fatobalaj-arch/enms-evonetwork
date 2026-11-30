create or replace function public.evo_link_report_line_to_contract()
returns trigger
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare
 v_project_id uuid;
 v_project_contract_id uuid;
 v_position_contract_item_id uuid;
 v_contract_item_id uuid;
 v_contract_unit text;
 v_contract_price numeric;
begin
 select project_id into v_project_id from public.evo_gpon_reports where id=new.report_id;
 if v_project_id is null then
   raise exception 'Raporti i punës nuk u gjet.';
 end if;
 select contract_id into v_project_contract_id from public.projects where id=v_project_id;
 if new.position_id is not null then
   select contract_item_id into v_position_contract_item_id
   from public.project_positions
   where id=new.position_id and project_id=v_project_id;
   if not found then raise exception 'Pozicioni nuk i përket projektit të raportit.'; end if;
   v_contract_item_id:=coalesce(new.contract_item_id,v_position_contract_item_id);
 else
   v_contract_item_id:=new.contract_item_id;
 end if;
 if v_contract_item_id is not null then
   select unit,unit_price into v_contract_unit,v_contract_price
   from public.evo_contract_items
   where id=v_contract_item_id and contract_id=v_project_contract_id;
   if not found then raise exception 'Pozicioni kontraktual nuk i përket kontratës aktive të projektit.'; end if;
   if lower(trim(coalesce(new.unit,'')))<>lower(trim(v_contract_unit)) then
     raise exception 'Njësia e raportuar (%) nuk përputhet me njësinë e kontratës (%).',new.unit,v_contract_unit;
   end if;
   new.contract_item_id:=v_contract_item_id;
   if new.unit_price is null then new.unit_price:=v_contract_price; end if;
 end if;
 return new;
end;
$$;
drop trigger if exists evo_gpon_report_line_contract_link on public.evo_gpon_report_items;
create trigger evo_gpon_report_line_contract_link
before insert or update of report_id,position_id,unit,contract_item_id
on public.evo_gpon_report_items
for each row execute function public.evo_link_report_line_to_contract();
