-- Make installation batch metadata readable by the authenticated admin UI.
grant select on table public.evo_installation_batches to authenticated;

-- Keep the existing admin-only SELECT RLS policy as the row-level boundary.

-- Rahovica is a normal project; GPON is its work category, not a separate project type.
update public.projects
set name='Rahovica',
    description='Projekt për realizimin e punimeve dhe raporteve në Rahovicë; përfshin zgjerimin e rrjetit, kabllot, xhuntat, spajsimet, FDB/FTB, splitterat dhe instalimet përkatëse.'
where id='e047440d-f683-40c8-9922-662f6a185c93';

update public.projects
set name='Hani i Elezit',
    description='Projekt për realizimin e punimeve dhe raporteve në Hani të Elezit dhe lokacionet përkatëse; përfshin punimet e rrjetit dhe instalimet.'
where id='5135fc7f-bac1-4864-9487-c18d21995e78';

-- Reattach the historical Rahovica reports to the real Rahovica project.
-- Preserve report IDs, dates, descriptions, statuses, worker IDs and item rows.
update public.work_reports
set project_id='e047440d-f683-40c8-9922-662f6a185c93'
where project_id='c85c76de-988f-4dfe-9117-b66ebb0cc6e7';

