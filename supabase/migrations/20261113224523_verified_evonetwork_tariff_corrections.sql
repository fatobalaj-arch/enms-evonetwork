-- Record the verified EvoNetwork tariff corrections applied on 2026-11-13.
-- Only exact known catalogue rows are changed; procurement/material prices and historical report snapshots remain untouched.
begin;

update public.work_position_prices
set price = 10.00, updated_at = now()
where position_id = 'e3079daf-aa48-4973-ba4a-304fd9537ae3'
  and price = 2.10;

update public.work_positions
set unit = 'copë'
where id = 'e3079daf-aa48-4973-ba4a-304fd9537ae3'
  and name = 'fdb'
  and (unit is null or unit = 'cop');

update public.work_position_prices
set price = 1.50, updated_at = now()
where position_id = '72a2c3bb-1f9f-43e5-8ca6-8a9ba596f55f'
  and price = 0.96;

update public.work_positions
set unit = 'fibër'
where id = '72a2c3bb-1f9f-43e5-8ca6-8a9ba596f55f'
  and name = 'splaisime'
  and (unit is null or unit = '');

update public.work_positions
set unit = 'metër'
where id in (
  '4799dfe6-64d7-4364-8945-856aa51c0532',
  'dcca435a-e50c-4bf6-89b5-4e2a095b29c9'
)
and unit is null;

commit;
