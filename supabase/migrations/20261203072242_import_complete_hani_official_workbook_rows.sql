-- Preserve the original Hani i Elezit UB24 workbook structure and every priced row,
-- including zero-realization positions. The source workbook is the authoritative record.
with target_import as (
  select hi.id
  from public.evo_historical_work_imports hi
  join public.projects p on p.id=hi.project_id
  where p.name='Hani i Elezit'
    and hi.source_filename='Kolaudimi UB 24-Paldenic, seqisht dhe goranc.xlsx'
    and hi.import_status='posted'
),
meta(line_no,estimated_quantity,section_title) as (
 values
 (7,950::numeric,'Kabllot optike për qasje dhe distributive (specifikimi teknik 1)'),
 (9,1050,'Kabllot optike ajrore të rrafshta - flat (specifikimi teknik 4)'),
 (10,17550,'Kabllot optike ajrore të rrafshta - flat (specifikimi teknik 4)'),
 (12,6600,'Kabllot optike ajrore ADSS me kapacitet (specifikimi teknik 5)'),
 (13,2400,'Kabllot optike ajrore ADSS me kapacitet (specifikimi teknik 5)'),
 (15,20,'Kabllo optike ajrore fundore (drop), me 1 fije, me konektorë SC (specifikimi teknik 7)'),
 (16,28,'Kabllo optike ajrore fundore (drop), me 1 fije, me konektorë SC (specifikimi teknik 7)'),
 (17,40,'Kabllo optike ajrore fundore (drop), me 1 fije, me konektorë SC (specifikimi teknik 7)'),
 (18,40,'Kabllo optike ajrore fundore (drop), me 1 fije, me konektorë SC (specifikimi teknik 7)'),
 (19,40,'Kabllo optike ajrore fundore (drop), me 1 fije, me konektorë SC (specifikimi teknik 7)'),
 (20,40,'Kabllo optike ajrore fundore (drop), me 1 fije, me konektorë SC (specifikimi teknik 7)'),
 (21,20,'Kabllo optike ajrore fundore (drop), me 1 fije, me konektorë SC (specifikimi teknik 7)'),
 (23,14,'Lidhëse (xhuntë) optike ajrore, për rrjet të qasjes; komplet (specifikimi teknik 9)'),
 (25,5,'Patch Panel i kompletuar (specifikimi teknik 13)'),
 (27,3,'Kuti shpërndarëse (distributive) optike me adapter, komplet (specifikimi teknik 15)'),
 (28,4,'Kuti shpërndarëse (distributive) optike me adapter, komplet (specifikimi teknik 15)'),
 (30,128,'Kuti shpërndarëse (distributive) optike me spliter të integruar (specifikimi teknik 16)'),
 (32,4,'Ndarës (splitter) optik - PLC (specifikimi teknik 19)'),
 (33,0,'Ndarës (splitter) optik - PLC (specifikimi teknik 19)'),
 (35,160,'Pajisje ankoruese, për kabllo optike ADSS (specifikimi teknik 22)'),
 (36,855,'Pajisje ankoruese, për kabllo optike ADSS (specifikimi teknik 22)'),
 (38,260,'Paisje ankoruese spirale (specifikimi teknik 24)'),
 (40,128,'Pigtail (specifikimi teknik 26)'),
 (42,12,'Patch kabllo me konektorë (specifikimi teknik 27)'),
 (44,60,'Paisje ndihmëse (PKV) për telekom (specifikimi teknik 30)'),
 (46,150,'PKV-22 (specifikimi teknik 32)'),
 (51,2,null),(52,1,null),(53,1,null),(54,0,null),(55,3.5,null),
 (56,7,null),(57,10,null),(58,1,null),(59,1,null),(60,7,null),
 (62,1200,'Testimi për depërtushmërinë e gypave në kanalizimin ekzistues (përshkrimi 21)'),
 (64,950,'Futja e kabllit optik me tërheqje në gypa (përshkrimi 24)'),
 (68,27600,null),
 (70,5,'Montimi dhe transportimi i Patch Panel i kompletuar (përshkrimi 28)'),
 (71,149,null),(72,792,null),(73,141,null),(74,0,null),
 (76,3,'Punë të paparapara'),(77,40,'Punë të paparapara')
)
update public.evo_historical_work_import_lines l
set estimated_quantity=m.estimated_quantity,section_title=m.section_title
from target_import ti,meta m
where l.import_id=ti.id and l.line_no=m.line_no;

with target_import as (
 select hi.id from public.evo_historical_work_imports hi
 join public.projects p on p.id=hi.project_id
 where p.name='Hani i Elezit'
   and hi.source_filename='Kolaudimi UB 24-Paldenic, seqisht dhe goranc.xlsx'
   and hi.import_status='posted'
)
update public.evo_historical_work_import_lines l
set description=case l.line_no
 when 15 then 'SC/UPC - SC/APC, 50m'
 when 16 then 'SC/UPC - SC/APC, 75m'
 when 17 then 'SC/UPC - SC/APC, 100m'
 when 18 then 'SC/UPC - SC/APC, 125m'
 when 19 then 'SC/UPC - SC/APC, 150m'
 when 20 then 'SC/UPC - SC/APC,  200m'
 when 21 then 'SC/UPC - SC/APC,  250m'
 when 23 then '48 fije'
 when 25 then '24 fije'
 when 28 then '12 fije'
 when 30 then '1X8, SC/APC'
 when 32 then '1x2'
 when 35 then 'Ф: 10-14mm'
 when 36 then 'Paisje ankoruese Ø3-18mm, KO ADSS/Flat(specifikimi teknik 23)'
 when 38 then 'me diametër të kabllos 8.6mm – 9.5mm'
 when 40 then 'Pigtail me kontektorë SC/UPC; 2mm, 2m'
 when 42 then 'Patch kabllo SC/UPC - SC/UPC; 2mm, 2m'
 when 62 then 'Prej Ø71m deri në Ø200mm'
 when 64 then '24-60 fije'
 when 70 then '24 fije'
 when 76 then 'Punëtor I kualifikuar (inxhinier apo udhëheqës punishte)'
 when 77 then 'Punëtor I pakualifikuar( teknik instalues, bagerist…)'
 else l.description end,
 work_code=case l.line_no
 when 51 then '1' when 52 then '4' when 53 then '5' when 54 then '6'
 when 55 then '10' when 56 then '12' when 57 then '13' when 58 then '15'
 when 59 then '22' when 60 then '25' when 62 then '26.2' when 64 then '29.2'
 when 68 then '32' when 70 then '34.2' when 71 then '40' when 72 then '41'
 when 73 then '45' when 74 then '46' when 76 then '48.1' when 77 then '48.2'
 else l.work_code end
from target_import ti
where l.import_id=ti.id;

with target_import as (
 select hi.id from public.evo_historical_work_imports hi
 join public.projects p on p.id=hi.project_id
 where p.name='Hani i Elezit'
   and hi.source_filename='Kolaudimi UB 24-Paldenic, seqisht dhe goranc.xlsx'
   and hi.import_status='posted'
)
insert into public.evo_historical_work_import_lines
 (import_id,source_line_key,line_no,client_location,work_code,description,quantity,unit,
  contract_item_id,item_code,unit_price,is_billable,estimated_quantity,section_title)
select ti.id,v.source_line_key,v.line_no,'',v.work_code,v.description,v.quantity,v.unit,
       v.contract_item_id,v.item_code,v.unit_price,v.is_billable,v.estimated_quantity,v.section_title
from target_import ti
cross join (values
 ('xlsx-row-27',27,'15.1','8 fije',0::numeric,'copë',null::uuid,'15.1',5.85::numeric,false,3::numeric,'Kuti shpërndarëse (distributive) optike me adapter, komplet (specifikimi teknik 15)'),
 ('xlsx-row-33',33,'19.3','1x8',0,'copë',null::uuid,'19.3',2.02,false,0,'Ndarës (splitter) optik - PLC (specifikimi teknik 19)'),
 ('xlsx-row-54',54,'6','Furnizimin, punimi, ngarkimin, transportimi, shkarkimin, hedhjen ne vepër i betonit MB 30,  vibrimin/ngjeshjen e betonit . Punimin e pahive (kallëpeve) se dërrasës me materiale tuaja dhe pas përfocimit largimin e tyre. Te gjitha këto konform vizatimit tip shoqërues ne projekt ose kërkesës sonë. Betoni MB 30 kryesisht do të përdoret për riparim të rrugëve dhe trotuareve,ndërtimin e pusetave, bazamenteve etj. Betoni ne objekt duhet te ketë granulometrinë,përbërjen, temperaturën dhe konsistencën e duhur(përshkrimi 6):',0,'m³','e026d4c2-76d7-4266-86bc-0c9be76b7c43'::uuid,'6.0',126,true,0,null),
 ('xlsx-row-74',74,'46','Punimi i dokumentacionit teknik të gjendjes faktike versioni final i skemës së  trasës në letër A4, P=1:500 në zonat urbane ndërsa në zonat rurale P=1:1000 në 3 kopje si dhe në soft copy (CD), me të gjitha të dhënat e nevojshme(përshkrimi 37).',0,'metër','fefe56c5-e69e-4228-a86e-a385c172cb7d'::uuid,'46.0',0.07,true,0,null)
) as v(source_line_key,line_no,work_code,description,quantity,unit,contract_item_id,item_code,unit_price,is_billable,estimated_quantity,section_title)
on conflict(import_id,source_line_key) do nothing;
