-- Keep the standalone installation component out of the worker work-report catalog.
-- The installation workflow is managed through the separate installation register.
update public.work_positions
set is_active = false
where code in ('7', 'LOT4-43')
  and is_active is true;
