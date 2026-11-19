update public.project_positions pp
set is_active = false
from public.projects p
where pp.project_id = p.id
  and p.status = 'archived'
  and pp.id = '72d98e2a-8373-4073-aa53-c0666393fecc'
  and pp.is_active = true;
