DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT schemaname, tablename,
      bool_or(cmd IN ('SELECT','ALL') AND 'authenticated' = ANY(roles)) AS can_select,
      bool_or(cmd IN ('INSERT','ALL') AND 'authenticated' = ANY(roles)) AS can_insert,
      bool_or(cmd IN ('UPDATE','ALL') AND 'authenticated' = ANY(roles)) AS can_update,
      bool_or(cmd IN ('DELETE','ALL') AND 'authenticated' = ANY(roles)) AS can_delete
    FROM pg_policies
    WHERE schemaname = 'public'
    GROUP BY schemaname, tablename
  LOOP
    IF r.can_select THEN EXECUTE format('GRANT SELECT ON TABLE %I.%I TO authenticated', r.schemaname, r.tablename); END IF;
    IF r.can_insert THEN EXECUTE format('GRANT INSERT ON TABLE %I.%I TO authenticated', r.schemaname, r.tablename); END IF;
    IF r.can_update THEN EXECUTE format('GRANT UPDATE ON TABLE %I.%I TO authenticated', r.schemaname, r.tablename); END IF;
    IF r.can_delete THEN EXECUTE format('GRANT DELETE ON TABLE %I.%I TO authenticated', r.schemaname, r.tablename); END IF;
  END LOOP;
END $$;
