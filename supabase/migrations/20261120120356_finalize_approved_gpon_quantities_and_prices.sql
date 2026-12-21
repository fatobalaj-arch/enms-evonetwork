
create or replace function public.evo_finalize_gpon_report_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved'
     and old.status is distinct from new.status
     and coalesce((select private.is_admin()), false) then
    update public.evo_gpon_report_items i
       set approved_quantity = coalesce(i.approved_quantity, i.quantity),
           approved_unit_price = coalesce(i.approved_unit_price, i.unit_price)
     where i.report_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.evo_finalize_gpon_report_approval() from public, anon, authenticated;

drop trigger if exists evo_gpon_finalize_report_approval on public.evo_gpon_reports;
create trigger evo_gpon_finalize_report_approval
after update of status on public.evo_gpon_reports
for each row
execute function public.evo_finalize_gpon_report_approval();

-- Repair already-approved historical rows only from their recorded quantities
-- and contract-derived unit_price snapshots. Accessory rows deliberately retain
-- NULL price because contract item 32.0 is priced per metre, not per accessory.
update public.evo_gpon_report_items i
   set approved_quantity = coalesce(i.approved_quantity, i.quantity),
       approved_unit_price = coalesce(i.approved_unit_price, i.unit_price)
  from public.evo_gpon_reports r
 where r.id = i.report_id
   and r.status = 'approved'
   and (i.approved_quantity is null or (i.approved_unit_price is null and i.unit_price is not null));
