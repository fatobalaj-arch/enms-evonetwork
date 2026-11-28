-- EVO Material Management v2: one unit price, immutable movement price snapshots, worker allocations and returns.
alter table public.evo_materials
  add column if not exists unit_price numeric(14,4) not null default 0 check (unit_price >= 0);

alter table public.evo_material_movements
  add column if not exists unit_price numeric(14,4) not null default 0 check (unit_price >= 0),
  add column if not exists worker_id uuid references public.profiles(id);

alter table public.evo_material_movements
  drop constraint if exists evo_material_movements_movement_type_check;
alter table public.evo_material_movements
  add constraint evo_material_movements_movement_type_check
  check (movement_type in ('in','out','return'));

create index if not exists evo_material_movements_worker_date_idx
  on public.evo_material_movements (worker_id, created_at desc);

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
  v_price numeric(14,4);
begin
  if not public.is_admin() then
    raise exception 'Vetëm administratori mund të regjistrojë lëvizje të materialeve.';
  end if;
  select current_stock, unit, is_active, unit_price
    into v_stock, v_unit, v_active, v_price
    from public.evo_materials
    where id = new.material_id
    for update;
  if not found then raise exception 'Materiali nuk u gjet.'; end if;
  if not v_active then raise exception 'Materiali është joaktiv.'; end if;
  if lower(btrim(v_unit)) <> lower(btrim(new.unit)) then
    raise exception 'Njësia nuk përputhet me katalogun e materialeve.';
  end if;
  -- Capture the current catalog price once; later price edits never rewrite history.
  if new.unit_price is null or new.unit_price = 0 then new.unit_price := v_price; end if;
  if new.movement_type = 'out' and v_stock < new.quantity then
    raise exception 'Stoku nuk mjafton. Gjendja aktuale: % %.', v_stock, v_unit;
  end if;
  if new.movement_type in ('in','return') then
    update public.evo_materials set current_stock=current_stock+new.quantity,updated_at=now() where id=new.material_id;
  else
    update public.evo_materials set current_stock=current_stock-new.quantity,updated_at=now() where id=new.material_id;
  end if;
  return new;
end;
$$;
