
create table if not exists public.evo_historical_work_imports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id),
  contract_id uuid not null references public.evo_contracts(id),
  title text not null,
  source_filename text not null,
  source_reference text,
  import_status text not null default 'posted' check (import_status in ('draft','posted','void')),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.evo_historical_work_import_lines (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references public.evo_historical_work_imports(id) on delete cascade,
  source_line_key text not null,
  line_no integer not null,
  client_location text not null,
  work_code text not null,
  description text not null,
  quantity numeric(14,3) not null check (quantity >= 0),
  unit text not null,
  contract_item_id uuid references public.evo_contract_items(id),
  item_code text,
  unit_price numeric(14,4),
  is_billable boolean not null default false,
  worker_name text,
  note text,
  created_at timestamptz not null default now(),
  unique(import_id, source_line_key)
);

create index if not exists evo_historical_imports_project_idx
  on public.evo_historical_work_imports(project_id, created_at desc);
create index if not exists evo_historical_import_lines_import_idx
  on public.evo_historical_work_import_lines(import_id, line_no);

alter table public.evo_historical_work_imports enable row level security;
alter table public.evo_historical_work_import_lines enable row level security;

drop policy if exists evo_historical_work_imports_admin_read on public.evo_historical_work_imports;
create policy evo_historical_work_imports_admin_read on public.evo_historical_work_imports
  for select to authenticated using (public.is_admin());

drop policy if exists evo_historical_work_import_lines_admin_read on public.evo_historical_work_import_lines;
create policy evo_historical_work_import_lines_admin_read on public.evo_historical_work_import_lines
  for select to authenticated using (
    exists (
      select 1 from public.evo_historical_work_imports i
      where i.id = import_id and public.is_admin()
    )
  );

grant select on public.evo_historical_work_imports, public.evo_historical_work_import_lines to authenticated;

do $$
declare
  v_import_id uuid := 'd8f0a9f1-7f58-4d6f-9f45-5e52f37d3b10';
begin
  if exists (select 1 from public.evo_historical_work_imports where id = v_import_id) then
    raise notice 'Historical import already exists; skipping seed.';
    return;
  end if;

  insert into public.evo_historical_work_imports
    (id, project_id, contract_id, title, source_filename, source_reference, import_status, notes)
  values
    (v_import_id,
     'd0a3f7d7-3c05-4843-9007-69566d8d6954',
     'b97a7973-c01f-41d0-a372-0d261b4022b3',
     'Raport i punimeve për pagesë – Telekom',
     'Raporti_punimeve_per_pages_Telekom_A4.pdf',
     'ChatGPT upload: turn442file0',
     'posted',
     'Import historik vetëm për projektin Intervenimet. Përjashtim vetëm për këtë raport: fundoret evidencohen si punë e Arianitit, pa pagesë. Shënimi “4 fije” te Muharrem Ademi dhe emrat me [?] ruhen si shënime të pakonfirmuara; 4 fijet nuk hyjnë në sasinë e spajsimeve. FDB-të faturohen sipas pozicionit 40.0.');

  insert into public.evo_historical_work_import_lines
    (import_id,line_no,source_line_key,client_location,work_code,description,quantity,unit,contract_item_id,item_code,unit_price,is_billable,worker_name,note)
  values
    -- 1 Adem Asllani
    (v_import_id,1,'01-cable','Adem Asllani','FLET 12F','Shtrirja e kabllos optike ajrore FLET 12F',180,'m','a40660b1-d9f6-461a-b1a1-9b201d3d577a','32.0',0.34,true,null,null),
    (v_import_id,1,'01-splice','Adem Asllani','Spajsim','Spajsim i fijeve optike',8,'fije','9fe9de7e-d4b3-41e7-8830-344dc8e83901','41.0',1.16,true,null,null),
    (v_import_id,1,'01-fdb','Adem Asllani','FDB','Montimi i kutisë shpërndarëse optike',1,'copë','81a39d76-b01f-44a9-b8a8-a1737ff939d6','40.0',2.10,true,null,null),
    (v_import_id,1,'01-fundore','Adem Asllani','Fundore','Fundore – evidencë, pa pagesë',10,'copë',null,null,null,false,'Arianiti','Punuar nga Arianiti; pa pagesë në këtë raport'),
    -- 2 Vesa Neziri
    (v_import_id,2,'02-cable','Vesa Neziri','FLET 12F','Shtrirja e kabllos optike ajrore FLET 12F',200,'m','a40660b1-d9f6-461a-b1a1-9b201d3d577a','32.0',0.34,true,null,null),
    (v_import_id,2,'02-splice','Vesa Neziri','Spajsim','Spajsim i fijeve optike',7,'fije','9fe9de7e-d4b3-41e7-8830-344dc8e83901','41.0',1.16,true,null,null),
    (v_import_id,2,'02-fdb','Vesa Neziri','FDB','Montimi i kutisë shpërndarëse optike',2,'copë','81a39d76-b01f-44a9-b8a8-a1737ff939d6','40.0',2.10,true,null,null),
    (v_import_id,2,'02-fundore','Vesa Neziri','Fundore','Fundore – evidencë, pa pagesë',12,'copë',null,null,null,false,'Arianiti','Punuar nga Arianiti; pa pagesë në këtë raport'),
    -- 3 Nexhmedin Bilagi
    (v_import_id,3,'03-cable','Nexhmedin Bilagi','FLET 12F','Shtrirja e kabllos optike ajrore FLET 12F',250,'m','a40660b1-d9f6-461a-b1a1-9b201d3d577a','32.0',0.34,true,null,null),
    (v_import_id,3,'03-splice','Nexhmedin Bilagi','Spajsim','Spajsim i fijeve optike',4,'fije','9fe9de7e-d4b3-41e7-8830-344dc8e83901','41.0',1.16,true,null,null),
    (v_import_id,3,'03-fdb','Nexhmedin Bilagi','FDB','Montimi i kutisë shpërndarëse optike',1,'copë','81a39d76-b01f-44a9-b8a8-a1737ff939d6','40.0',2.10,true,null,null),
    (v_import_id,3,'03-fundore','Nexhmedin Bilagi','Fundore','Fundore – evidencë, pa pagesë',14,'copë',null,null,null,false,'Arianiti','Punuar nga Arianiti; pa pagesë në këtë raport'),
    -- 4 Dubrav
    (v_import_id,4,'04-cable','Dubrav','FLET 12F','Shtrirja e kabllos optike ajrore FLET 12F',200,'m','a40660b1-d9f6-461a-b1a1-9b201d3d577a','32.0',0.34,true,null,null),
    (v_import_id,4,'04-splice','Dubrav','Spajsim','Spajsim i fijeve optike',3,'fije','9fe9de7e-d4b3-41e7-8830-344dc8e83901','41.0',1.16,true,null,null),
    (v_import_id,4,'04-fundore','Dubrav','Fundore','Fundore – evidencë, pa pagesë',7,'copë',null,null,null,false,'Arianiti','Punuar nga Arianiti; pa pagesë në këtë raport'),
    -- 5 Bani Reqica
    (v_import_id,5,'05-cable','Bani Reqica','FLET 2F','Shtrirja e kabllos optike ajrore FLET 2F',230,'m','a40660b1-d9f6-461a-b1a1-9b201d3d577a','32.0',0.34,true,null,null),
    (v_import_id,5,'05-splice','Bani Reqica','Spajsim','Spajsim i fijeve optike',4,'fije','9fe9de7e-d4b3-41e7-8830-344dc8e83901','41.0',1.16,true,null,null),
    (v_import_id,5,'05-fdb','Bani Reqica','FDB','Montimi i kutisë shpërndarëse optike',1,'copë','81a39d76-b01f-44a9-b8a8-a1737ff939d6','40.0',2.10,true,null,null),
    (v_import_id,5,'05-fundore','Bani Reqica','Fundore','Fundore – evidencë, pa pagesë',7,'copë',null,null,null,false,'Arianiti','Punuar nga Arianiti; pa pagesë në këtë raport'),
    -- 6 Bajta e Kabicos Jaskov [?]
    (v_import_id,6,'06-cable','Bajta e Kabicos Jaskov [?]','FLET 12F','Shtrirja e kabllos optike ajrore FLET 12F',375,'m','a40660b1-d9f6-461a-b1a1-9b201d3d577a','32.0',0.34,true,null,'Emri/lokacioni shënuar me [?] në PDF'),
    (v_import_id,6,'06-fundore','Bajta e Kabicos Jaskov [?]','Fundore','Fundore – evidencë, pa pagesë',48,'copë',null,null,null,false,'Arianiti','Punuar nga Arianiti; pa pagesë në këtë raport; emri kërkon konfirmim'),
    -- 7 Kaçanik
    (v_import_id,7,'07-cable','Kaçanik','FLET 4F','Shtrirja e kabllos optike ajrore FLET 4F',420,'m','a40660b1-d9f6-461a-b1a1-9b201d3d577a','32.0',0.34,true,null,null),
    (v_import_id,7,'07-splice','Kaçanik','Spajsim','Spajsim i fijeve optike',9,'fije','9fe9de7e-d4b3-41e7-8830-344dc8e83901','41.0',1.16,true,null,null),
    (v_import_id,7,'07-fundore','Kaçanik','Fundore','Fundore – evidencë, pa pagesë',20,'copë',null,null,null,false,'Arianiti','Punuar nga Arianiti; pa pagesë në këtë raport'),
    -- 8 Vahide Elezi
    (v_import_id,8,'08-cable','Vahide Elezi','FLET 4F','Shtrirja e kabllos optike ajrore FLET 4F',350,'m','a40660b1-d9f6-461a-b1a1-9b201d3d577a','32.0',0.34,true,null,null),
    (v_import_id,8,'08-splice','Vahide Elezi','Spajsim','Spajsim i fijeve optike',8,'fije','9fe9de7e-d4b3-41e7-8830-344dc8e83901','41.0',1.16,true,null,null),
    (v_import_id,8,'08-fundore','Vahide Elezi','Fundore','Fundore – evidencë, pa pagesë',14,'copë',null,null,null,false,'Arianiti','Punuar nga Arianiti; pa pagesë në këtë raport'),
    -- 9 Bajram Syla (Thesare Syla [?])
    (v_import_id,9,'09-cable','Bajram Syla (Thesare Syla [?])','FLET 8F','Shtrirja e kabllos optike ajrore FLET 8F',475,'m','a40660b1-d9f6-461a-b1a1-9b201d3d577a','32.0',0.34,true,null,'Emri alternativ në kllapa me [?] në PDF'),
    (v_import_id,9,'09-splice','Bajram Syla (Thesare Syla [?])','Spajsim','Spajsim i fijeve optike',8,'fije','9fe9de7e-d4b3-41e7-8830-344dc8e83901','41.0',1.16,true,null,null),
    (v_import_id,9,'09-fundore','Bajram Syla (Thesare Syla [?])','Fundore','Fundore – evidencë, pa pagesë',22,'copë',null,null,null,false,'Arianiti','Punuar nga Arianiti; pa pagesë në këtë raport'),
    -- 10 Muharrem Ademi
    (v_import_id,10,'10-cable','Muharrem Ademi','FLET 4F','Shtrirja e kabllos optike ajrore FLET 4F',550,'m','a40660b1-d9f6-461a-b1a1-9b201d3d577a','32.0',0.34,true,null,null),
    (v_import_id,10,'10-fdb','Muharrem Ademi','FDB','Montimi i kutisë shpërndarëse optike',1,'copë','81a39d76-b01f-44a9-b8a8-a1737ff939d6','40.0',2.10,true,null,null),
    (v_import_id,10,'10-fundore','Muharrem Ademi','Fundore','Fundore – evidencë, pa pagesë',22,'copë',null,null,null,false,'Arianiti','Punuar nga Arianiti; pa pagesë në këtë raport'),
    -- 11 Abdul Rrahman Elezi
    (v_import_id,11,'11-duct','Abdul Rrahman Elezi','ADSS 6F / futja në gyp Ø100 mm','Futja e kabllit optik në gyp Ø100 mm, 6F (pozicioni kontraktual 29.1)',200,'m','850e9191-5b09-4d28-973b-5b1876a0cd6d','29.1',0.26,true,null,'PDF shënon ADSS 6F; përdoruesi konfirmoi 12F. Ø100 mm është diametri i gypit.'),
    (v_import_id,11,'11-fdb','Abdul Rrahman Elezi','FDB','Montimi i kutisë shpërndarëse optike',1,'copë','81a39d76-b01f-44a9-b8a8-a1737ff939d6','40.0',2.10,true,null,null),
    -- 12 Naim Çalaj
    (v_import_id,12,'12-cable','Naim Çalaj','FLET 4F','Shtrirja e kabllos optike ajrore FLET 4F',670,'m','a40660b1-d9f6-461a-b1a1-9b201d3d577a','32.0',0.34,true,null,null),
    (v_import_id,12,'12-splice','Naim Çalaj','Spajsim','Spajsim i fijeve optike',8,'fije','9fe9de7e-d4b3-41e7-8830-344dc8e83901','41.0',1.16,true,null,null),
    (v_import_id,12,'12-fdb','Naim Çalaj','FDB','Montimi i kutisë shpërndarëse optike',1,'copë','81a39d76-b01f-44a9-b8a8-a1737ff939d6','40.0',2.10,true,null,null),
    (v_import_id,12,'12-fundore','Naim Çalaj','Fundore','Fundore – evidencë, pa pagesë',28,'copë',null,null,null,false,'Arianiti','Punuar nga Arianiti; pa pagesë në këtë raport'),
    -- 13 Korab Tasholli
    (v_import_id,13,'13-cable','Korab Tasholli','FLET 4F','Shtrirja e kabllos optike ajrore FLET 4F',200,'m','a40660b1-d9f6-461a-b1a1-9b201d3d577a','32.0',0.34,true,null,null),
    (v_import_id,13,'13-splice','Korab Tasholli','Spajsim','Spajsim i fijeve optike',4,'fije','9fe9de7e-d4b3-41e7-8830-344dc8e83901','41.0',1.16,true,null,null),
    (v_import_id,13,'13-fdb','Korab Tasholli','FDB','Montimi i kutisë shpërndarëse optike',1,'copë','81a39d76-b01f-44a9-b8a8-a1737ff939d6','40.0',2.10,true,null,null),
    -- 14 Shtime – Rr. Skënderbeu
    (v_import_id,14,'14-cable','Shtime – Rr. Skënderbeu','FLET 12F','Shtrirja e kabllos optike ajrore FLET 12F',325,'m','a40660b1-d9f6-461a-b1a1-9b201d3d577a','32.0',0.34,true,null,null),
    (v_import_id,14,'14-splice','Shtime – Rr. Skënderbeu','Spajsim','Spajsim i fijeve optike',18,'fije','9fe9de7e-d4b3-41e7-8830-344dc8e83901','41.0',1.16,true,null,null),
    (v_import_id,14,'14-fdb','Shtime – Rr. Skënderbeu','FDB','Montimi i kutisë shpërndarëse optike',2,'copë','81a39d76-b01f-44a9-b8a8-a1737ff939d6','40.0',2.10,true,null,null);

  insert into public.evo_billing_entries
    (source_module,source_record_id,source_line_key,project_id,contract_id,contract_item_id,item_code,
     description_snapshot,unit_snapshot,quantity,unit_price_snapshot,billing_status,posted_at)
  select
    'historical_pdf_import', l.import_id, l.source_line_key,
    i.project_id, i.contract_id, l.contract_item_id, l.item_code,
    l.description || ' — ' || l.client_location,
    l.unit, l.quantity, l.unit_price, 'posted', now()
  from public.evo_historical_work_import_lines l
  join public.evo_historical_work_imports i on i.id=l.import_id
  where l.import_id=v_import_id and l.is_billable=true
  on conflict (source_module,source_record_id,source_line_key) do nothing;
end $$;

