-- Correct the unambiguous S8 point markers in existing Google Earth imports.
-- Source labels and geometry are preserved; only the GIS category is corrected.
begin;
update public.evo_gis_assets
set asset_type = 'splitter', updated_at = now()
where asset_type = 'unknown'
  and lower(btrim(name)) = 's8'
  and geometry->>'type' = 'Point';
commit;
