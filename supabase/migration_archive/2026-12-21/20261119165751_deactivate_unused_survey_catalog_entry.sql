begin;
update public.work_positions
set is_active = false
where id = '671774d6-5a8b-4d54-8fb4-bd2d58a7ee01'
  and name ilike '%Inqizimi gjeodet i trasesë%'
  and is_active = true;
commit;
