# EVO CORE — Inventari i plotë i moduleve dhe strukturës

Auditimi: 2026-12-21  
Depoja kanonike: `fatobalaj-arch/enms-evonetwork`  
Baza e kodit: `main` — commit Production `4d3db2d`  
Degë korrigjimesh: `audit/evo-core-full-remediation-followup-20261221`  
Qëllimi: inventar i plotë dhe plan i numëruar për auditimin modul pas moduli. Ky dokument dallon qartë gjendjen e verifikuar nga pikat që presin testim praktik.

## 1. Inventari i moduleve

| Nr. | Moduli | Fusha kryesore e auditimit | Gjendja |
|---:|---|---|---|
| 1 | EVO CORE / motori qendror | inicializimi, health checks, komandat, logimi, raporti i auditimit | Në auditim |
| 2 | Autentikimi | login, logout, rikthimi i sesionit, token refresh, reset password | Ruajtja e qasjes është kusht |
| 3 | Autorizimet dhe pronësia | role admin/worker, owner boundary, JWT, API/RPC, RLS | Kontroll read-only i kryer pjesërisht |
| 4 | Paneli i drejtorit | navigimi, kartat, statistikat, veprimet administrative | Në auditim |
| 5 | Paneli i punëtorit | formulari i vetëm i raportit, qasja dhe rrjedha ekzistuese | Pa ndryshime të paautorizuara |
| 6 | Projektet | krijim, aktivizim, arkivim, dukshmëri, lidhje me kontrata | Në auditim |
| 7 | Punëtorët dhe profilet | profile, status, caktime, lidhje me raporte; pa tabelë aktive të veçantë për ekipe/automjete në skemën aktuale | Në auditim |
| 8 | Raportet ditore | ruajtja, dublikatat, korrigjimi, aprovimi, historiku | Në auditim |
| 9 | Inteligjenca e raporteve | klasifikimi, pozicionet, pasiguria, review manual | Në auditim |
| 10 | Instalimet | batch, publikimi, marrja përsipër, statusi, historia | Në auditim |
| 11 | Detyrat prioritare | publikimi nga drejtori, njoftimet, përgjegjësia | Të mbetet burim i veçantë |
| 12 | Intervenimet | krijimi, claim atomik, lirimi, përfundimi, statuset, historia | Në auditim të thellë |
| 13 | Shpenzimet e intervenimeve | formulari i punëtorit, kontrata snapshot, projekti i caktuar, review, billing idempotent | Migrimi i aplikuar; verifikimi pas migrimit |
| 14 | GPON | raportet, sasitë, finalizimi, historiku | Në auditim |
| 15 | Materialet | katalogu, hyrjet, daljet, lëvizjet | Në auditim |
| 16 | Pozicionet dhe katalogu | kodet, njësitë, aktivizimi, burimi autoritativ | Në auditim |
| 17 | Kontratat | kontrata aktive, versionet, historiku, lidhja me projektin | Zonë kritike; pa ndryshim çmimesh |
| 18 | Financat e projekteve | të hyrat, shpenzimet, pagesat, snapshot-et | Kërkon rakordim |
| 19 | Faturimi | pozicionet e kontratës, burimi, unikësia dhe anti-duplicate | Në auditim |
| 20 | Pagat | paga bazë, shtesat, zbritjet, pagesat, korrigjimet | Në auditim |
| 21 | Mungesat | regjistrimi, arsyeja, 50 EUR, mbyllja mujore më datën 5 | Logjika teknike e verifikuar; test praktik i hapur |
| 22 | Pushimet vjetore | parametrat, festat, kërkesat dhe aprovimet | Në auditim |
| 23 | Libri Ndërtimor | gjenerimi, pozicionet, lidhja me raportet dhe eksporti | Në auditim |
| 24 | Mbyllja e projekteve | validimi, raportet e hapura, kontrata, evidenca | Në auditim |
| 25 | Njoftimet ditore | kujtesat, prioritetet dhe dërgimi | Konfigurimi i kujtesës 18:00 verifikuar |
| 26 | Push subscriptions | abonimet, dërgesat, dështimet, idempotency | Në auditim |
| 27 | Privatësia dhe lejet e shfletuesit | lejet e panevojshme, ruajtja e të dhënave dhe kufijtë e privatësisë; lokacioni i punëtorëve mbetet i çaktivizuar sipas vendimit | Në auditim |
| 28 | Backup dhe rikuperimi | eksporti, enkriptimi, checksum, email, restore rehearsal | Backup i suksesshëm; restore ende i paprovuar |
| 29 | Konfigurimi administrativ | konfigurimi, revision, histori, audit | Në auditim |
| 30 | Supabase struktura | tabelat, relacionet, funksionet, RLS, grants, indekset, migrimet | 74 tabela publike të inventarizuara |
| 31 | API dhe Edge Functions | validimi, JWT, service role, gabimet, timeout, idempotency | Në auditim |
| 32 | Frontend, JavaScript dhe CSS | inicializimi, renderimi, navigimi, responsive, ruajtja | Në auditim |
| 33 | GitHub, Vercel dhe CI/CD | branch, PR, workflow, env, preview isolation, Production | Kontroll i pjesshëm i kryer |
| 34 | Integriteti i të dhënave | dublikatat, referencat e humbura, historiku, importet | Në auditim |
| 35 | Testet dhe release gate | syntax, regressions, stability, E2E, restore, Production smoke | Testimi real i pronarit mbetet në fund |

## 2. Inventari i 74 tabelave publike

### Identiteti, punëtorët dhe administrimi
- `profiles`
- `evo_worker_guidelines`
- `evo_work_terms_acceptances`
- `evo_worker_salary_settings`
- `evo_annual_leave_settings`
- `evo_annual_leave_holidays`
- `evo_annual_leave_requests`
- `evo_worker_absences`
- `evo_worker_absence_monthly_closeouts`
- `evo_admin_config`
- `evo_admin_config_history`
- `evo_change_audit`

### Projekte, pozicione dhe raporte ditore
- `projects`
- `project_positions`
- `project_position_prices`
- `project_work_entries`
- `work_positions`
- `work_position_prices`
- `positions`
- `work_reports`
- `work_report_items`
- `evo_project_text_reports`
- `evo_project_text_report_items`
- `evo_work_report_intelligence_items`
- `evo_historical_work_imports`
- `evo_historical_work_import_lines`
- `evo_project_subprojects`
- `work_reports_archive`

### Instalimet dhe detyrat/intervenimet
- `evo_installation_batches`
- `evo_installations`
- `evo_installation_entries`
- `evo_installation_events`
- `evo_priority_tasks`
- `evo_priority_task_updates`
- `evo_priority_task_events`
- `evo_interventions`
- `evo_intervention_events`
- `evo_intervention_expense_reports`
- `evo_intervention_expense_report_items`
- `evo_intervention_finance`
- `evo_intervention_finance_items`

### GPON dhe materialet
- `evo_gpon_expansion_records`
- `evo_gpon_reports`
- `evo_gpon_report_items`
- `evo_gpon_report_events`
- `evo_gpon_finalizations`
- `evo_gpon_finalization_items`
- `evo_materials`
- `evo_material_movements`
- `lot4_ferizaj_catalog`

### Kontratat, financat dhe mbyllja e projekteve
- `evo_contracts`
- `evo_contract_items`
- `evo_catalog_contract_mappings`
- `evo_contract_settings`
- `evo_contract_default_history`
- `evo_billing_entries`
- `evo_project_finance`
- `evo_project_payments`
- `evo_operating_expenses`
- `evo_project_closeout_mappings`
- `evo_project_closeout_state`
- `evo_construction_books`
- `evo_construction_book_entries`

### Pagat dhe raportimi financiar i punëtorëve
- `evo_worker_payroll`
- `evo_worker_payroll_closeouts`
- `evo_worker_payroll_correction_audit`

### Njoftimet dhe monitorimi
- `push_subscriptions`
- `push_reminder_runs`
- `push_reminder_deliveries`
- `evo_director_daily_reports`
- `evo_director_daily_report_status`
- `evo_daily_report_opens`
- `evo_worker_report_status_feed`
- `evo_worker_priority_task_feed`

**Shënim për burimet e intervenimeve:** `evo_priority_tasks` është burimi aktiv i faqes `priorities`, e cila në navigim paraqitet si “Intervenimet”. `evo_interventions` dhe `evo_intervention_events` janë tabela të trashëguara pa rreshta në snapshot-in aktual. Në navigimin aktual nuk ka faqe të dytë të veçantë me emrin “Detyrat prioritare”; nëse kjo duhet të jetë rrjedhë e ndarë nga intervenimet, kërkon vendim funksional para çdo ndarjeje. Nuk fshihen dhe nuk bashkohen tabela pa analizë të plotë të historikut.

## 3. Gjetjet e verifikuara në Production

1. **RLS:** 74/74 tabela publike kanë RLS aktive.
2. **Tabelat pa politika RLS:** dy tabela administrative nuk kanë policy, por privilegjet e lexuara janë vetëm për `postgres` dhe `service_role`; kjo është e qëllimshme dhe nuk zgjerohet me policy të përgjithshme.
3. **SECURITY DEFINER:** katër paralajmërime u kontrolluan në trupat e funksioneve. Claim-i i instalimit verifikon identitetin/rolin e punëtorit; funksionet e mungesave kërkojnë `private.is_admin()`. Nuk u bë ndryshim.
4. **Indekset:** 82 indekse shfaqen pa përdorim në statistikat aktuale. Nuk fshihen pa analizë. Pesë indekset e foreign-key janë tashmë në Production.
5. **Migrimet:** Supabase kthen 274 migrime të aplikuara. Pesë indekset janë regjistruar me versionin `20261221124556` dhe emrin `20261221000100_evo_missing_fk_supporting_indexes`. Manifesti i degës së auditimit harmonizohet me ledger-in real.
6. **Intervenimet:** snapshot-i aktual ka 7 detyra të mbyllura dhe 0 aktive. Tabela e vjetër `evo_interventions` ka 0 rreshta.
7. **Shpenzimet e intervenimeve:** ekziston një raport i aprovuar me `contract_id` null dhe një rresht pa `contract_item_id`/kod/përshkrim snapshot. Çmimi i ruajtur nuk është zero. Raporti nuk ndryshohet automatikisht.
8. **Mungesat:** cron-i ditor i mbylljes mujore është aktiv dhe ekzekutimi i fundit i kontrolluar përfundoi me sukses. Snapshot-i aktual ka 0 mungesa dhe 0 rreshta pagash; testimi me të dhëna reale mbetet i hapur.
9. **Kujtesat:** Vercel ka dy orare UTC për dërgimin 18:00 lokal dhe retry 19:00 lokal, me regjistrim idempotent. Variablat e nevojshme janë të konfiguruara në Production.
10. **Backup:** run `46557728307` i datës 2026-12-01 përfundoi SUCCESS. Verifikimi i sekreteve, eksporti, enkriptimi, artifact dhe dërgimi i email-it përfunduan SUCCESS. Restore rehearsal mbetet i paprovuar.
11. **Auth:** leaked-password protection raportohet si WARN; organizata Supabase është në planin Free dhe konfigurimi kërkon plan më të lartë. Nuk ndryshohet nga SQL.
12. **GitHub:** dega `main` nuk ka branch protection të konfirmuar/aktivizuar për required status checks. Lidhja aktuale nuk ekspozon veprimet administrative për ta ndryshuar.
13. **Production:** commit-i `06618cd` është publikuar dhe deployment-i Vercel është READY. Ky është publikim ekzistues, jo publikim i auditimit të ri.
14. **Katalogu i kontratës:** kontrata aktive `TK-LOT4-FERIZAJ` ka 67 pozicione dhe 67 lidhje katalogu. Kërkesa e mëparshme për 65 pozicione thelbësore duhet rakorduar; dy pozicionet shtesë nuk fshihen pa miratim.
15. **Katalogu i punës:** 254 pozicione pune; 93 kanë burim katalogu pa mapping të kësaj kontrate dhe 94 nuk kanë burim katalogu. Këto nuk faturohen automatikisht; pozicionet e raportuara pa mapping shfaqen për review.
16. **Raportet e aprovuara pa faturim:** 8 raporte të aprovuara; 3 pa rreshta faturimi. Njëri nuk ka rreshta pune, dy përmbajnë aksesorë SC/UPC pa mapping kontraktual. Finance overview i paraqet si të palidhura; nuk u krijua faturim i hamendësuar.
17. **Pozicionet historike Rahovica:** 121 nga 193 pozicione kanë `contract_item_id` null, por janë në projektin e arkivuar pa `project_work_entries`, raporte pune ose raporte GPON. Importi historik ka 34 rreshta të faturueshëm me mapping; katalogu bosh nuk u ndryshua.
18. **Finance overview:** lexon `evo_billing_entries` dhe agregaton burimet e aprovuara të raporteve, instalimeve, GPON, importeve historike dhe intervenimeve. Pesë rreshtat zero në `evo_project_finance` janë placeholder-a të qëllimshëm; UI i shënon si vlera në pritje, jo si kontrata të konfirmuara.
19. **Intervenimet:** 7 rreshta financash, 2 me total zero; kjo mund të jetë intervenim i mbyllur pa shpenzim të dorëzuar. Nuk plotësohen automatikisht.
20. **Kujtesat dhe backup:** konfigurimi i kujtesës 18:00 dhe backup-i i 1 dhjetorit janë verifikuar; restore rehearsal mbetet i hapur.
21. **Çmimet e shpenzimeve të intervenimeve:** RLS aktualisht lejonte punëtorin të lexonte totalin e raportit dhe snapshot-et e çmimeve të rreshtave të veta. Formulari i punëtorit përdor API server-side dhe nuk ka nevojë për këtë SELECT; migrimi i aplikuar i kufizon këto dy tabela te administratori.

## 4. Gjetjet konkrete të intervenimeve

### 4.1 Kontrata historike në aprovimin financiar
Funksioni aktual i aprovimit përdorte kontratën aktuale të projektit, ndërsa raporti ruan kontratën në momentin e dorëzimit. Kjo mund të lidhë një raport të vjetër me kontratë të re.

**Korrigjimi në degën e auditimit:** aprovimi përdor kontratën dhe snapshot-et e raportit; raportet legacy pa kontratë ose me lidhje të paqarta mbeten `review_required`. Nuk ndryshohen raportet e aprovuara.

### 4.2 Formulari i shpenzimeve nuk kishte call-site në UI
Funksioni i formularit dhe handler-i ekzistonin, por formulari nuk thirrej në detajet e intervenimit. Punëtori nuk mund ta arrinte rrjedhën nga ndërfaqja.

**Korrigjimi në degën e auditimit:** formulari shfaqet në detajet e intervenimit vetëm për punëtorin që e ka marrë përsipër; kontrolli server-side i pronësisë mbetet autoritativ.

### 4.3 Mbyllja dhe dërgimi i shpenzimeve
Dërgimi duhet të kryhet nga punëtori përgjegjës para mbylljes. Formulari është opsional; mbyllja e intervenimit nuk duhet të varet nga dërgimi i shpenzimeve.

**Korrigjimi në degën e auditimit:** kontrolli i statusit aktiv rikthehet në RPC-në e dërgimit, për të mos lejuar dërgim të ri pas mbylljes.

### 4.4 Rregulli i aksesorëve i lidhur me kontratën

Finance overview kishte një UUID të ngurtë për pozicionin 32.0 dhe i përjashtonte aksesorët nga faturimi pa kontrolluar kontratën e zgjedhur. Kjo mund të bartte rregullin e Telekom LOT4 te një kontratë tjetër.

**Korrigjimi në degën e auditimit:** pozicioni 32.0 zgjidhet brenda kontratës aktive dhe rregulli i përfshirjes zbatohet vetëm kur kontrata është `TK-LOT4-FERIZAJ` dhe pozicioni përputhet. Për kontrata të tjera aksesorët nuk përjashtohen automatikisht; shfaqen për mapping/review derisa të konfirmohet rregulli i ri.

### 4.5 Çmimet e raporteve të shpenzimeve të dukshme për punëtorin

RLS lejonte punëtorët të lexonin raportet e veta të shpenzimeve dhe rreshtat përkatës, ku ruhen `calculated_total`, `unit_price_snapshot` dhe të dhëna të kontratës. Formulari i punëtorit dërgon raportin përmes API-së server-side; në kodin aktual nuk ka ekran që kërkon SELECT të drejtpërdrejtë të këtyre tabelave.

**Korrigjimi i aplikuar:** u hoqën politikat e leximit për punëtorët dhe zëvendësohen me policy vetëm për administratorin. Punëtori vazhdon të dërgojë raportin përmes API-së; API-ja kthen vetëm konfirmimin dhe ID-në e raportit, jo çmime ose total. Migrimi është aplikuar në Production si `20261221134506_evo_intervention_expense_contract_snapshot_guard`.

### 4.7 Caktimi i projektit për intervenimet

Rrjedha e vjetër kërkonte që punëtori të zgjidhte projektin dhe nënprojektin kur mbyllte intervenimin. Kjo ia kalonte identifikimin e projektit punëtorit, ndonëse projekti duhet të caktohet nga drejtori.

**Korrigjimi në degën e auditimit:**
- Formulari i krijimit të intervenimit në panelin e drejtorit kërkon projekt pune aktiv me kontratë dhe nënprojekt/lokacion kur ekziston.
- API-ja ruan `target_project_id` dhe `target_subproject_id` në detyrë dhe i verifikon para krijimit.
- Formulari i punëtorit ka vetëm një fushë teksti për raportimin e punës së kryer.
- Mbyllja përdor projektin dhe lokacionin e caktuar nga drejtori; punëtori nuk dërgon ID projekti.
- Lista e intervenimeve për punëtorin nuk kthen ID-të e projektit/nënprojektit.
- Përgjigjja e punëtorit është konfirmim i thjeshtë; klasifikimi, numri i rreshtave dhe vlera financiare mbeten të brendshme.

Në snapshot-in aktual nuk ka intervenime aktive dhe 7 janë të mbyllura. Historiku nuk ndryshohet. Intervenimet e reja krijohen me lidhjen e projektit që në fillim.

### 4.8 Projekti i saktë në faturimin e shpenzimeve

Kontrolli i funksionit të shpenzimeve zbuloi se ai përdorte `evo_priority_tasks.project_id`, që është projekti i kutisë së intervenimeve, në vend të `target_project_id`, që drejtori cakton si projekt real të punës. Kjo mund ta lidhte raportin me kontratën e gabuar dhe të postonte faturimin në projektin e gabuar.

**Korrigjimi i aplikuar:**
- Dërgimi dhe aprovimi i shpenzimeve lexojnë të dy `target_project_id`.
- Shtohet foreign key `target_project_id → projects.id` me `ON DELETE RESTRICT`, që projekti i referuar të mos fshihet dhe të mos mbetet lidhje e varur.
- Shtohen regression guards për të dy funksionet dhe integritetin e referencës.
- Kontrolli read-only në Production gjeti 4 detyra të lidhura me projekt dhe 0 referenca të prishura.

Në snapshot-in aktual ka 7 intervenime të mbyllura: 4 kanë projekt destinacion të lidhur dhe 3 historike nuk kanë `target_project_id`. Nuk u bë lidhje e hamendësuar; raportet e tyre financiare, nëse paraqiten për aprovim, duhet të mbeten për verifikim manual. U verifikuan 0 referenca të prishura për projektet/nënprojektet ekzistuese.

Ky korrigjim është aplikuar në Production përmes migrimit `20261221134506`.

### 4.6 Mbrojtja e raporteve ditore dhe analizës së brendshme

U verifikua se SELECT i punëtorit mbi raportin e vet përfshinte `calculated_total`, ndërsa politika e `evo_work_report_intelligence_items` lejonte leximin e snapshot-eve të çmimeve dhe lidhjeve të kontratës. Këto të dhëna nuk duhet të jenë pjesë e panelit të punëtorit.

**Korrigjimi i aplikuar në migrim dhe UI:**
- Hiqet SELECT i përgjithshëm mbi `work_reports`; punëtorit i jepen vetëm kolonat operative pa `calculated_total`.
- Administratori lexon totalin përmes view `evo_admin_work_reports`, i cili përdor funksionin e mbrojtur `private.evo_admin_list_work_reports()`.
- `evo_work_report_intelligence_items` bëhet vetëm për administratorin.
- Worker UI ngarkon vetëm fushat jo-financiare; analiza nuk ngarkohet në panelin e punëtorit.
- API-ja e raportit injoron `project_id`, `project_subproject_id` dhe `items` të dërguara nga punëtori; projekti/lokacioni nxirren vetëm nga teksti, ndërsa rastet e paqarta ruhen për administratorin.
- Endpoint-i që kthen listën e projekteve/pozicioneve është vetëm për administratorin; përgjigjet e dorëzimit nuk kthejnë status klasifikimi, numra rreshtash ose njoftime.
- Realtime i punëtorëve përjashton tabelat që përmbajnë çmime/snapshot-e dhe përdor feed të veçantë me fusha të sigurta. Trigger-at e raporteve, rreshtave dhe intervenimeve e përditësojnë feed-in, kështu ruhet rifreskimi automatik pa ekspozuar çmime, shënime të brendshme ose ID të projektit.

Nuk ndryshohen login, rolet, faqet e lejuara, dukshmëria e projekteve ose formulari i raportimit.

## 5. Kontrata standarde për adapter

Çdo adapter i ri duhet të implementojë:
1. `describe()`: emri, versioni, aftësitë dhe burimi autoritativ.
2. `authorize(actor, action)`: verifikim server-side i identitetit, rolit dhe pronësisë.
3. `read(query)`: lexim me filtra, kufi dhe pagination.
4. `plan(command)`: validim i parametrave dhe plan pa efekte anësore.
5. `execute(plan, approval)`: vetëm veprime allowlist, revision precondition dhe idempotency key.
6. `verify(receipt)`: rilexim nga burimi autoritativ.
7. `rollback(receipt)`: vetëm kur veprimi është i kthyeshëm dhe rollback është provuar.

Asnjë adapter nuk lejohet të pranojë SQL, emra tabelash ose emra funksionesh arbitrare nga teksti i përdoruesit.

## 6. Renditja e punës pas inventarit

1. Mbyllja e auditimit të moduleve dhe dokumentimi i çdo gjetjeje me rëndësi, rrezik dhe varësi.
2. Korrigjimi i gjetjeve të sigurta në një degë të vetme.
3. Testet automatike dhe kontrolli i regresionit pas çdo grupi korrigjimesh.
4. Harmonizimi i migrimeve me ledger-in real Supabase; asnjë `db push` masiv.
5. Verifikimi i RLS, grants, funksioneve, API-ve, Edge Functions dhe cron jobs.
6. Kontrolli i preview-ve me Supabase/cron/push të çaktivizuar; preview nuk lidhet me Production.
7. Një PR i vetëm përfundimtar, një bashkim në `main`, pastaj një publikim Production.
8. Pas publikimit: kontrolli i health, runtime errors dhe smoke tests.
9. Testimi praktik nga pronari me llogari admin dhe worker.

## 7. Kufizime që nuk shkelen

- Nuk ndryshohet login, roli, autorizimi, page allowlist, dukshmëria e projekteve ose rrjedha e punëtorëve pa miratim të veçantë.
- Nuk fshihen të dhëna historike, raporte të aprovuara, pozicione, çmime ose kontrata.
- Nuk krijohet degë testuese Supabase dhe nuk kryhen shkrime eksperimentale në databazën Production.
- Nuk rikthehet planifikimi ditor i ekipeve ose automjeteve.
- Nuk ndryshohet formulari i vetëm i raportimit ditor të punëtorit.
- Nuk bëhet publikim tjetër në Production para përfundimit të auditimit dhe korrigjimeve.
- Testimin praktik përfundimtar e kryen pronari; nuk shënohet E2E si i përfunduar pa prova reale.

## 8. Gjendja e release-it

- PR #262 është bashkuar në `main`; Production aktualisht është READY në commit `06618cd`.
- PR #263 mban korrigjimet e para të auditimit; nuk është bashkuar.
- Migrimi i snapshot-it të kontratës është aplikuar në Supabase Production si version `20261221134506`.
- Preview branch është izoluar me URL/keys sentinel; nuk ka deployment preview të krijuar në momentin e kontrollit.
- Branch protection, leaked-password protection dhe restore rehearsal mbeten pika të jashtme/manuale.

Ky inventar është burimi i rendit të auditimit. Gjetjet e reja shtohen me numër në vazhdim; nuk fshihen gjetjet e mëparshme dhe nuk shënohet asnjë modul si i përfunduar pa kontrollin e kodit, databazës dhe testit përkatës.


## 9. Rifreskimi i auditimit — 2026-12-23

### 9.1 Gjendja e aplikacionit dhe release-it
- Supabase `Enms-evonetwork`: `ACTIVE_HEALTHY`, PostgreSQL `17.11.0.018`.
- Vercel Production `evonetwork-production-final`: `READY`, branch `main`, commit `4d3db2db2b91e681775502e38246a4b1f307d7f4`.
- Smoke test read-only: faqja hyrëse HTTP 200, `/assets/app.js?v=130` HTTP 200 dhe `/public-sw.js` HTTP 200; service worker është `evo-shell-v60`.
- Header-i Production vazhdon të bllokojë geolocation: `camera=(), microphone=(), geolocation=()`. Nuk u aktivizua GPS.
- Vercel runtime errors: asnjë në 24 orët e fundit të kontrolluara.
- EVO CORE audit: 76/76 kontrolle kalojnë në `main`.
- GitHub quality gate në main run #3005 dështoi vetëm te 3 pritshmëri të vjetruara të service-worker cache në `tests/evo-stability.test.js`. PR #277 i përditëson testet; run #3007 kaloi të gjitha hapat, përfshirë syntax, npm test, stability, security guards, Edge Function dhe whitespace. PR mbetet i hapur; Preview Vercel për degën nuk u shfaq ende. Nuk është bërë merge ose Production deploy nga PR #277.

### 9.2 Kontrolli i freskët i Supabase Advisors
- 74/74 tabela në schema `public` kanë RLS aktive.
- `evo_admin_config` dhe `evo_admin_config_history` nuk kanë policies, por grant-et e lexuara janë vetëm për `postgres` dhe `service_role`. Kjo përputhet me rrjedhën server-side; mos shto policy të përgjithshme.
- Katër RPC `SECURITY DEFINER` shfaqen si paralajmërime sepse `authenticated` mund t'i ekzekutojë. U verifikua se `anon` nuk mund t'i ekzekutojë. `evo_claim_installation` kontrollon `auth.uid()` dhe punëtorin aktiv; tri RPC-të e mungesave kontrollojnë `private.is_admin()`. Mos revoko EXECUTE pa zëvendësuar rrjedhën ekzistuese dhe pa testuar UI-në.
- `auth_leaked_password_protection` mbetet i çaktivizuar. Kërkon konfigurim në Supabase Auth/planin përkatës; nuk u ndryshua nga SQL.
- U gjet një foreign key pa indeks mbështetës: `evo_priority_tasks.target_project_id`. Indeksi ekzistues `(target_subproject_id, target_project_id)` është partial me kusht `target_subproject_id IS NOT NULL`, prandaj nuk mbulon të gjitha rreshtat. Kërkohet indeks i plotë për `target_project_id`, pas përgatitjes së migrimit dhe kontrollit të release-it.
- Dy paralajmërime RLS initplan prekin `evo_worker_report_status_feed_read` dhe `evo_worker_priority_task_feed_read`; rishiko përdorimin e `(select auth.uid())` / `(select auth.<function>())` në një migrim të veçantë të testuar.
- 82 indekse shfaqen si të papërdorura në statistikat aktuale. Nuk fshihen pa query plans dhe trafik real; numri i ulët i përdorimit nuk provon se indeksi është i panevojshëm.

### 9.3 Gjetje shtesë nga smoke test-i i HTML
- HTML i Production përmban 5 blloqe `<style>`: `evo-single-styles`, `evo-auth-visibility-final`, `evo-worker-minimal-panel`, `evo-albanian-branding-final`, `evo-no-eagle`. Kjo nuk përputhet me objektivin e mëparshëm të konsolidimit në një burim stilesh. U regjistrua si gjetje e ulët prioriteti; nuk u ndryshua në këtë fazë për të mos ndryshuar renditjen e CSS pa test vizual.
- Fotot/dekorimet e shqiponjës dhe flamurit janë të fshehura në CSS-in aktiv të Production; mos i rikthe.

### 9.4 Kufizimet financiare dhe të historikut që mbeten
- Kontrata aktive LOT4 ka 67 pozicione. Kërkesa për 65 duhet rakorduar me dokumentin zyrtar; mos fshi dy pozicione me hamendje.
- Katër rreshta të aprovuar SC/UPC–SC/APC dhe katër hyrjet përkatëse të Librit Ndërtimor mbeten pa pozicion kontraktual aktiv. Ruaji të pandryshuara derisa të jepet tarifë/kategori e miratuar.
- Tre intervenime historike nuk kanë `target_project_id`; mos i lidh automatikisht me projekt nga teksti/lokacioni.
- Një raport i aprovuar i shpenzimeve të intervenimit ka `contract_id` null dhe rresht pa lidhje kontraktuale; kërkon shqyrtim manual, jo faturim të hamendësuar.
- Restore rehearsal i backup-it ende nuk është provuar. Backup-i i suksesshëm nuk barazohet me rikuperim të provuar.
- Testimi vizual/E2E me sesionet reale të drejtorit dhe punëtorëve në telefon/desktop mbetet i hapur.

### 9.5 Veprimet pasuese
1. Mbyll PR #277 vetëm pasi Preview dhe kontrollet e tij të jenë verifikuar; mos e bashko si release final para përfundimit të auditimit.
2. Përgatit migrimin additive për indeksin e plotë `target_project_id` dhe optimizimin e dy RLS policies; testo në ambient të izoluar para çdo aplikimi.
3. Verifiko setting-un e leaked-password protection në Auth pa ndryshuar rrjedhën e login-it.
4. Rishiko 82 indekset me query plans, jo me fshirje automatike.
5. Kryej restore rehearsal në projekt të veçantë dhe testimin e plotë të roleve admin/worker.
6. Vazhdo auditimin e moduleve sipas inventarit nr. 1–35; mos e shëno asnjë modul si të përfunduar vetëm nga kontrollet statike.


### 9.6 Audit i thelluar i raporteve dhe faturimit — 23.12.2026

Kontrolli read-only i 10 raporteve të aprovuara dhe 6 raporteve në pritje zbuloi përjashtime historike që nuk duhen korrigjuar automatikisht.

**Raporte të aprovuara me lidhje kontraktuale të paplota:**
- 10.11.2026: 3 rreshta, shuma e rreshtave €21.95, `calculated_total` €0.00; të tre rreshtat nuk kanë `contract_item_id`.
- 11.11.2026: 1 rresht €3.73, `calculated_total` €0.00; mungon `contract_item_id`.
Këto janë të dhëna historike të aprovuara. Çmimet ekzistuese nuk u ndryshuan dhe nuk u krijua lidhje kontraktuale e hamendësuar.

**Mospërputhje e konfirmuar për raportin e 18.12.2026:**
- Përshkrimi përmban testimin e 2,000 m gyp dhe pastrimin e 20 pusetave.
- Analiza EVO u përditësua në 21:19 me pozicionin 26.2, 2,000 m × €0.26 = €520.00, plus pozicionin 25.0, 20 copë × €15.75 = €315.00.
- Në `work_report_items` dhe në `evo_billing_entries` u gjet vetëm pozicioni 25.0 me €315.00.
- Raporti u aprovua më 20.12.2026; trigger-i i faturimit e vendosi totalin final në €315.00. Pra rreshti i analizuar 26.2 prej €520.00 nuk u transferua në rreshtin e faturueshëm.
- Kjo është mospërputhje e historikut të aprovuar dhe mund të jetë nënfaturim €520.00. Nuk u bë ndryshim i raportit, librit apo faturimit; kërkon vendim dhe verifikim të drejtorit para çdo korrigjimi.

**Raportet në pritje:**
- Janë 6 gjithsej; 5 kanë `calculated_total = NULL`.
- Dy raporte të 06.12 kanë rreshta pa klasifikim; një raport i 10.12 ka total €480.00 dhe një pozicion pune të lidhur; raportet 13.12 dhe 16.12 përmbajnë vetëm shënime pa sasi të identifikueshme; raporti 22.12 për Bondsteel ka 2 rreshta pune të lidhur dhe 3 rreshta në shqyrtim.
- Nuk u aprovua, refuzua, ndryshua apo rillogarit asnjë raport gjatë auditimit.

### 9.7 Përforcimi i kontrollit të aprovimit në PR #277

Në degën e auditimit u shtuan kontrolle server-side për aprovimin e raporteve:
1. Çdo pozicion i faturueshëm duhet të ketë pozicion katalogu, kontratë dhe snapshot çmimi/njësie/sasie të vlefshëm.
2. Totali i `work_report_items` duhet të përputhet me totalin e ruajtur të raportit.
3. Çdo rresht pune i analizës EVO duhet të përputhet një-për-një sipas pozicionit, sasisë, njësisë, `contract_item_id` dhe çmimit me rreshtat e faturueshëm.
4. `line_total` duhet të jetë sasia × snapshot-i i çmimit.
5. Rreshtat e klasifikuar manualisht me status `resolved` pranohen vetëm kur snapshot-et e tyre janë të plota; rreshtat materialë të zgjidhur nuk trajtohen si punë faturuese.

Këto kontrolle synojnë të parandalojnë përsëritjen e rastit të 18.12. Ato nuk riparojnë automatikisht raportet e aprovuara në të kaluarën. Totali i një raporti në pritje mund të jetë NULL sipas ciklit aktual; ai finalizohet nga trigger-i i faturimit pas aprovimit, prandaj NULL vetëm nuk e bllokon raportin nëse të gjithë rreshtat e faturueshëm dhe snapshot-et janë të vlefshme. PR #277 mbetet i hapur; asnjë ndryshim nuk është publikuar në Production dhe asnjë migrim Supabase nuk është aplikuar.
