
begin;
update public.work_positions w
set is_active=false
where w.source_catalog_id is null
   or not exists (
     select 1 from public.lot4_ferizaj_catalog c
     where c.id=w.source_catalog_id
       and c.category='Punët ndërtimore dhe profesionale'
   );
delete from public.work_position_prices p
using public.work_positions w
where p.position_id=w.id
  and (w.source_catalog_id is null
       or not exists (
         select 1 from public.lot4_ferizaj_catalog c
         where c.id=w.source_catalog_id
           and c.category='Punët ndërtimore dhe profesionale'
       ));
update public.work_position_prices p
set price=c.price_with_vat,updated_at=now()
from public.work_positions w
join public.lot4_ferizaj_catalog c on c.id=w.source_catalog_id
where p.position_id=w.id
  and c.category='Punët ndërtimore dhe profesionale'
  and p.price is distinct from c.price_with_vat;
commit;

