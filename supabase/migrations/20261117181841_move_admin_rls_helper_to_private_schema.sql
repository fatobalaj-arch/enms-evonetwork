
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
      and is_active is true
  );
$function$;

revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

do $migration$
declare
  p record;
  new_qual text;
  new_check text;
  statement text;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (
        coalesce(qual, '') like '%is_admin()%'
        or coalesce(with_check, '') like '%is_admin()%'
      )
  loop
    new_qual := case when p.qual is null then null
      else regexp_replace(p.qual, '(^|[^[:alnum:]_.])is_admin\(\)', '\1private.is_admin()', 'g')
    end;
    new_check := case when p.with_check is null then null
      else regexp_replace(p.with_check, '(^|[^[:alnum:]_.])is_admin\(\)', '\1private.is_admin()', 'g')
    end;

    statement := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    if new_qual is not null then
      statement := statement || format(' using (%s)', new_qual);
    end if;
    if new_check is not null then
      statement := statement || format(' with check (%s)', new_check);
    end if;
    execute statement;
  end loop;
end;
$migration$;

create or replace function public.evo_apply_material_movement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_stock numeric(14,3);
  v_unit text;
  v_active boolean;
  v_price numeric(14,4);
begin
  if not private.is_admin() then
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
  if new.unit_price is null or new.unit_price = 0 then new.unit_price := v_price; end if;
  if new.movement_type = 'out' and v_stock < new.quantity then
    raise exception 'Stoku nuk mjafton. Gjendja aktuale: % %.', v_stock, v_unit;
  end if;
  if new.movement_type in ('in','return') then
    update public.evo_materials
      set current_stock = current_stock + new.quantity, updated_at = now()
      where id = new.material_id;
  else
    update public.evo_materials
      set current_stock = current_stock - new.quantity, updated_at = now()
      where id = new.material_id;
  end if;
  return new;
end;
$function$;

revoke all on function public.is_admin() from public, anon, authenticated;
