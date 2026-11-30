-- Classify numbered splitter labels from imported Google Earth folders.
begin;
update public.evo_gis_assets
set asset_type = 'splitter', updated_at = now()
where asset_type = 'unknown'
  and geometry->>'type' = 'Point'
  and lower(btrim(name)) ~ '^(s[0-9]+|sp[l]?[0-9]+[-/][a-z0-9]+)$';
commit;
