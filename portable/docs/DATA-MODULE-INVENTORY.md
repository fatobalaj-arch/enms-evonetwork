# EVO Portable — inventory i hartëzimi i të dhënave

Status: analizë e kodit online në degën `main`; nuk është migrim dhe nuk ndryshon Supabase/Production.

## Burimi i analizës
- `assets/app.js` (291,096 karaktere; blob SHA `45a06ab3e69f930f91ad5c9862279a8ffdc3d5ad`)
- `api/` dhe `supabase/migrations/` në `main`
- Gjendja e parë e paketës: PWA + Supabase SDK i ngarkuar nga CDN; API kërkon internet.
- PWA service worker ruan shell-in/statikët, jo një kopje të plotë të bazës së të dhënave. Prandaj nuk është ende EVO offline i plotë.

## Modulet që duhen mbuluar në versionin desktop

| Moduli në EVO | Të dhënat/tabelat e identifikuara | Rregulli offline |
|---|---|---|
| Identiteti dhe rolet | `profiles`, endpoint `/api/workers/manage` | përdorues lokal i aktivizuar; role admin/punëtor; pa kredenciale admin në USB |
| Projekte dhe katalog pune | `projects`, `work_positions`, `lot4_ferizaj_catalog` | kopje lokale vetëm e fushave të lejuara për rolin |
| Raportet ditore | `work_reports`, `work_report_items`, `/api/reports` | ruajtje lokale atomike; UUID idempotent; status i qartë lokal/i sinkronizuar |
| Çmimet dhe financat | `work_position_prices` (përmes leximit të çmimeve), `project_position_prices`, `evo_contracts`, `evo_contract_items`, `evo_contract_settings`, `evo_billing_entries`, `evo_project_finance`, `evo_project_payments`, `evo_operating_expenses`, `evo_worker_payroll` | vetëm admin; mos i dërgo kurrë çmimet te përdoruesi punëtor |
| Detyrat prioritare | endpoint `/api/priority-tasks` dhe tabelat e historikut të migrimeve | pretendimi offline shënohet PENDING; serveri vendos përfundimisht nëse është i lirë |
| Instalimet | `evo_installations`, `evo_installation_batches`, endpoint `/api/installations` | ruaj ID/batch/historik; pretendim offline nuk garantohet unik derisa serveri ta konfirmojë |
| Intervenimet | endpoint-et `/api/intervention-expenses`; `evo_intervention_finance`, `evo_intervention_finance_items` | hapur/mbyllur, komentet dhe shpenzimet ruhen si ngjarje; mos mbyll në cloud pa konfirmim sinkronizimi |
| Materialet/depo | `evo_materials`, `evo_material_movements` | lëvizjet janë ngjarje; sasia llogaritet nga lëvizjet, jo me mbishkrim pa histori |
| GPON Rahovica | `evo_gpon_expansion_records`, `evo_gpon_reports`, `evo_admin_gpon_report_items`, `project_positions`, `project_work_entries`, `evo_project_text_reports`, `evo_project_text_report_items`, `evo_project_closeout_mappings` | ruaj klasifikimet dhe pozicionet e veçanta; nuk bashkohet me raportet e zakonshme |
| Njoftimet | `/api/director-notices` | kopje leximi; njoftimi i ri lokal etiketohet si draft derisa të publikohet online |
| Njoftimet push | `/api/push/subscribe` | nuk janë kusht për punë offline; aktivizohen kur ka internet |

## API-të e identifikuara
- `/api/workers/manage`
- `/api/reports`
- `/api/director-notices`
- `/api/priority-tasks`
- `/api/installations`
- `/api/intervention-expenses`
- `/api/gpon/reports`
- `/api/push/subscribe`

## Kufijtë e sigurisë dhe sinkronizimit
1. Klienti desktop nuk përmban service-role key, çelësa privatë nënshkrimi, apo kredenciale të administratorit.
2. Çelësi i bazës lokale mbahet jashtë USB-së, i mbrojtur me mekanizmin e sigurt të Windows-it; skedari i bazës duhet të jetë SQLCipher i verifikuar, jo SQLite i zakonshëm i quajtur gabimisht i enkriptuar.
3. Fjalëkalimet lokale ruhen me Argon2id (salt unik dhe parametra të testuar), kurrë tekst i hapur.
4. Ngjarjet e daljes përdorin UUID të pandryshueshëm dhe të njëjtin UUID në çdo riprovim. Serveri duhet të ketë deduplikim real për çdo lloj ngjarjeje, jo vetëm për raportet ditore.
5. Konfliktet nuk zgjidhen me last-write-wins. Raportet, materialet, pagesat, statuset e instalimeve dhe mbylljet kërkojnë politika specifike.
6. Çmimet dhe kolonat financiare nuk shkarkohen fare në pajisjen punëtore; fshehja vizuale nuk është kontroll sigurie.
7. Pajisjet e ndara/offline nuk mund të garantojnë që dy punëtorë nuk e marrin të njëjtin instalim. Shfaqet pretendim lokal në pritje dhe zgjidhet gjatë sinkronizimit.
8. Dalja e sigurt e USB-së, kopja rezervë dhe rikthimi testohen para përdorimit real.

## Çfarë mungon para se të quhet aplikacion i gatshëm
- Adaptues lokal për secilin modul dhe validime ekuivalente me online.
- Paketim Electron për Windows 10/11, instalues dhe version portable.
- SQLCipher real dhe verifikim i skedarëve DB/WAL/backup.
- Aktivizim i nënshkruar për punë pa internet dhe revokim/afat vlefshmërie.
- Sinkronizues me cursor, retry/backoff, idempotency server-side dhe ekran konflikti.
- Teste automatike + prova manuale në dy PC të ndarë, duke përfshirë konfliktin e instalimeve dhe rikthimin nga backup.

## Vendimi i implementimit
Mos kopjo të gjithë `app.js` në Electron dhe mos e bëj thjesht cache të faqes. Ndërto shtresë lokale të të dhënave dhe UI desktop që përdor të njëjtat rregulla biznesi, pastaj lidhe me API-në online për sinkronizim. Degë e izoluar: `feature/evo-portable-offline`.
