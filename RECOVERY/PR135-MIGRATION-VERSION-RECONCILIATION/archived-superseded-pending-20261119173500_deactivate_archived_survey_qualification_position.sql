update public.project_positions pp
set is_active = false
from public.projects p
where pp.project_id = p.id
  and p.status = 'archived'
  and p.name = 'Arkivuar – raportet historike Rahovica'
  and pp.name = 'Inqizimi gjeodet i trasesë sipas metodës GIS para mbylljes së kanalit (përshkrimi 38)'
  and pp.is_active = true;
