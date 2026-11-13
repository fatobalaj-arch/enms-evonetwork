-- EVO Material Management v1
-- A separate stock ledger; does not alter work reports or installation entries.
create table if not exists public.evo_materials (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 160),
  category text not null default 'Tjetër' check (char_length(btrim(category)) between 2 and 80),
  sku text,
  unit text not null default 'copë' check (char_length(btrim(unit)) between 1 and 30),
  min_stock numeric(14,3) not null default 0 check (min_stock >= 0),
  current_stock numeric(14,3) not null default 0 check (current_stock >= 0),
  is_active boolean not null default true,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists evo_materials_sku_unique
  on public.evo_materials (lower(btrim(sku))) where nullif(btrim(sku),'') is not null;
create index if not exists evo_materials_active_name_idx
  on public.evo_materials (is_active, name);

create table if not exists public.evo_material_movements (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.evo_materials(id),
  project_id uuid references public.projects(id),
  movement_type text not null check (movement_type in ('in','out')),
  quantity numeric(14,3) not null check (quantity > 0),
  unit text not null check (char_length(btrim(unit)) between 1 and 30),
  note text not null default '' check (char_length(note) <= 1000),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists evo_material_movements_material_date_idx
  on public.evo_material_movements (material_id, created_at desc);
create index if not exists evo_material_movements_project_date_idx
  on public.evo_material_movements (project_id, created_at desc);

create or replace function public.evo_apply_material_movement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stock numeric(14,3);
  v_unit text;
  v_active boolean;
begin
  if not public.is_admin() then
    raise exception 'Vetëm drejtori mund të regjistrojë lëvizje të materialeve.';
  end if;
  select current_stock, unit, is_active
    into v_stock, v_unit, v_active
    from public.evo_materials
    where id = new.material_id
    for update;
  if not found then raise exception 'Materiali nuk u gjet.'; end if;
  if not v_active then raise exception 'Materiali është joaktiv.'; end if;
  if lower(btrim(v_unit)) <> lower(btrim(new.unit)) then
    raise exception 'Njësia nuk përputhet me katalogun e materialeve.';
  end if;
  if new.movement_type = 'out' and v_stock < new.quantity then
    raise exception 'Stoku nuk mjafton. Gjendja aktuale: % %.', v_stock, v_unit;
  end if;
  if new.movement_type = 'in' then
    update public.evo_materials set current_stock=current_stock+new.quantity,updated_at=now() where id=new.material_id;
  else
    update public.evo_materials set current_stock=current_stock-new.quantity,updated_at=now() where id=new.material_id;
  end if;
  return new;
end;
$$;
drop trigger if exists evo_material_movement_apply on public.evo_material_movements;
create trigger evo_material_movement_apply
before insert on public.evo_material_movements
for each row execute function public.evo_apply_material_movement();

alter table public.evo_materials enable row level security;
alter table public.evo_material_movements enable row level security;
drop policy if exists evo_materials_admin_read on public.evo_materials;
create policy evo_materials_admin_read on public.evo_materials for select to authenticated using ((select public.is_admin()));
drop policy if exists evo_materials_admin_insert on public.evo_materials;
create policy evo_materials_admin_insert on public.evo_materials for insert to authenticated with check ((select public.is_admin()) and created_by=auth.uid());
drop policy if exists evo_materials_admin_update on public.evo_materials;
create policy evo_materials_admin_update on public.evo_materials for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists evo_material_movements_admin_read on public.evo_material_movements;
create policy evo_material_movements_admin_read on public.evo_material_movements for select to authenticated using ((select public.is_admin()));
drop policy if exists evo_material_movements_admin_insert on public.evo_material_movements;
create policy evo_material_movements_admin_insert on public.evo_material_movements for insert to authenticated with check ((select public.is_admin()) and created_by=auth.uid());
