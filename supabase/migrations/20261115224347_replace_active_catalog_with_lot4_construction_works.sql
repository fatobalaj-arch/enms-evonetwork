alter table public.work_positions add column if not exists source_catalog_id uuid references public.lot4_ferizaj_catalog(id);
create unique index if not exists work_positions_source_catalog_id_uidx on public.work_positions(source_catalog_id) where source_catalog_id is not null;
update public.work_positions set is_active = false where is_active is distinct from false;
with source_rows as (
 select c.*, count(*) over (partition by lower(trim(c.category)), lower(trim(c.name))) as duplicate_name_count
 from public.lot4_ferizaj_catalog c
 where c.category = 'Punët ndërtimore dhe profesionale'
)
insert into public.work_positions (id, name, category, unit, description, is_active, code, source_catalog_id)
select gen_random_uuid(), case when duplicate_name_count > 1 then name || ' (' || code || ')' else name end,
 category, unit, name, true, 'LOT4-' || code, id
from source_rows c
where not exists (select 1 from public.work_positions w where w.source_catalog_id = c.id);
insert into public.work_position_prices (position_id, price)
select w.id, c.price_with_vat
from public.work_positions w
join public.lot4_ferizaj_catalog c on c.id = w.source_catalog_id
where c.category = 'Punët ndërtimore dhe profesionale'
  and c.price_with_vat is not null
  and not exists (select 1 from public.work_position_prices p where p.position_id = w.id);

