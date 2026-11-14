update public.project_positions
set name='Shtrënguese ADSS nga Posta',
    category='Pajisje ankoruese dhe përforcuese të rrjetit ajror',
    unit='copë',
    updated_at=now()
where id='9c45105f-5f3b-445e-ab91-3fcdd7aa6e88' and project_id='e047440d-f683-40c8-9922-662f6a185c93';

update public.evo_gpon_report_items
set position_id='a6fa09f9-08b7-4808-8c2d-4c16b2930f92',
    category='Pajisje ankoruese dhe përforcuese të rrjetit ajror'
where report_id='182713d9-566a-469e-8f66-ce005cbe7ac4' and position_name='Kapse FLAT';

update public.evo_gpon_report_items
set position_id='93bfa4dc-abd6-4165-a65f-fc4486e12493',
    category='Xhunta',
    unit='copë'
where report_id='182713d9-566a-469e-8f66-ce005cbe7ac4' and category='joint' and position_name='Xhuntë 72F';

update public.evo_gpon_report_items
set position_id='9c45105f-5f3b-445e-ab91-3fcdd7aa6e88',
    position_name='Shtrënguese ADSS nga Posta',
    category='Pajisje ankoruese dhe përforcuese të rrjetit ajror',
    unit='copë'
where report_id='182713d9-566a-469e-8f66-ce005cbe7ac4' and position_name='ADSS nga Posta – metrazhi i panjohur';

insert into public.evo_gpon_report_items
(report_id,position_id,position_code,position_name,category,unit,quantity,note)
select '182713d9-566a-469e-8f66-ce005cbe7ac4','18cb8710-a64a-4a7f-8b4b-efb5393f3ed5',null,'Fundore',
       'Pajisje ankoruese dhe përforcuese të rrjetit ajror','copë',20,
       'Data burimore: 2026-10-15 | Lokacioni: Rahovicë–Pojat | Statusi burimor: completed | Referencat: WA-20261015-RHVP-ADSS18 dhe WA-20261015-RHVP-FLET12 | Detaje: 10 fundore në raportin ADSS 18F dhe 10 fundore në raportin Flet 12F. Pozicion i ndarë nga metrazhi i kabllove sipas klasifikimit të projektit.'
where not exists (
 select 1 from public.evo_gpon_report_items
 where report_id='182713d9-566a-469e-8f66-ce005cbe7ac4' and position_name='Fundore'
);
