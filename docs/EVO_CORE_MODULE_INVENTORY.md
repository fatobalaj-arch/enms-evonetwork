# EVO CORE — Inventari i plotë i moduleve dhe strukturës

Auditimi: 2026-12-21  
Depoja kanonike: `fatobalaj-arch/enms-evonetwork`  
Baza e kodit: `main` — commit Production `06618cd`  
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
| 13 | Shpenzimet e intervenimeve | formulari i punëtorit, kontrata snapshot, projekti i caktuar, review, billing idempotent | Gjetjet në korrigjim; migrimi pending |
| 14 | GPON | raportet, sasitë, finalizimi, historiku | Gjetje kritike në korrigjim; formulari i punëtorit dhe API-ja po kufizohen |
| 15 | Materialet | katalogu, hyrjet, daljet, lëvizjet | Admin-only; 0 materiale/0 lëvizje në Production; hardening pending |
| 16 | Pozicionet dhe katalogu | kodet, njësitë, aktivizimi, burimi autoritativ | 66/66 pozicione aktive të mapuara, pa dublikime; mospërputhja 65/66/67 e hapur |
| 17 | Kontratat | kontrata aktive, versionet, historiku, lidhja me projektin | 67/67 mapping; ndërrimi i parazgjedhur prek vetëm projekte të reja; mungon UI për menaxhim/ri-caktim |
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
| 30 | Supabase struktura | tabelat, relacionet, funksionet, RLS, grants, indekset, migrimet | 72 tabela publike të inventarizuara |
| 31 | API dhe Edge Functions | validimi, JWT, service role, gabimet, timeout, idempotency | Në auditim |
| 32 | Frontend, JavaScript dhe CSS | inicializimi, renderimi, navigimi, responsive, ruajtja | Në auditim |
| 33 | GitHub, Vercel dhe CI/CD | branch, PR, workflow, env, preview isolation, Production | Kontroll i pjesshëm i kryer |
| 34 | Integriteti i të dhënave | dublikatat, referencat e humbura, historiku, importet | Në auditim |
| 35 | Testet dhe release gate | syntax, regressions, stability, E2E, restore, Production smoke | Testimi real i pronarit mbetet në fund |

## 2. Inventari i 72 tabelave publike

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

### Tabelat e reja në migrimin pending (ende jo në Production)
- `evo_worker_report_status_feed` — ruan rifreskimin realtime të raporteve pa ekspozuar shënime/financa.
- `evo_worker_priority_task_feed` — rifreskon intervenimet pa dërguar ID të projektit/nënprojektit.
- `evo_worker_gpon_report_feed` — rifreskon statusin GPON pa ekspozuar lokacion, pozicione, çmime ose histori administrative.

**Shënim për burimet e intervenimeve:** `evo_priority_tasks` është burimi aktiv i faqes `priorities`, e cila në navigim paraqitet si “Intervenimet”. `evo_interventions` dhe `evo_intervention_events` janë tabela të trashëguara pa rreshta në snapshot-in aktual. Në navigimin aktual nuk ka faqe të dytë të veçantë me emrin “Detyrat prioritare”; nëse kjo duhet të jetë rrjedhë e ndarë nga intervenimet, kërkon vendim funksional para çdo ndarjeje. Nuk fshihen dhe nuk bashkohen tabela pa analizë të plotë të historikut.

## 3. Gjetjet e verifikuara në Production

1. **RLS:** 72/72 tabela publike kanë RLS aktive.
2. **Tabelat pa politika RLS:** dy tabela administrative nuk kanë policy, por privilegjet e lexuara janë vetëm për `postgres` dhe `service_role`; kjo është e qëllimshme dhe nuk zgjerohet me policy të përgjithshme.
3. **SECURITY DEFINER:** katër paralajmërime u kontrolluan në trupat e funksioneve. Claim-i i instalimit verifikon identitetin/rolin e punëtorit; funksionet e mungesave kërkojnë `private.is_admin()`. Nuk u bë ndryshim.
4. **Indekset:** 82 indekse shfaqen pa përdorim në statistikat aktuale. Nuk fshihen pa analizë. Pesë indekset e foreign-key janë tashmë në Production.
5. **Migrimet:** Supabase kthen 273 migrime të aplikuara. Pesë indekset janë regjistruar me versionin `20261221124556` dhe emrin `20261221000100_evo_missing_fk_supporting_indexes`. Manifesti i degës së auditimit harmonizohet me ledger-in real.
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
21. **Çmimet e shpenzimeve të intervenimeve:** RLS aktualisht lejonte punëtorin të lexonte totalin e raportit dhe snapshot-et e çmimeve të rreshtave të veta. Formulari i punëtorit përdor API server-side dhe nuk ka nevojë për këtë SELECT; migrimi pending i kufizon këto dy tabela te administratori.
22. **GPON – lidhja e projektit:** Production nuk ka projekt aktiv me emrin e saktë `Rahovica`; të katër raportet GPON ekzistuese janë të lidhura me projektin aktiv `Objektet banesore – Faza 3` (4 raporte, 4 rreshta pozicionesh). API-ja kërkonte emrin e saktë `Rahovica`, prandaj moduli mund të dështonte në hapje. Dega e auditimit e zgjidh projektin nga lidhja ekzistuese e raporteve; asnjë raport historik nuk zhvendoset.
23. **GPON – privatësia:** punëtori kishte SELECT direkt në raportet GPON dhe historikun e tyre; kishte gjithashtu SELECT në disa kolona të pozicioneve. API-ja kthente lokacion/nënprojekt, pozicione dhe të dhëna të rishikimit. Migrimi pending i bën tabelat burimore API-only dhe shton feed të sigurt realtime.
24. **GPON – rrjedha e punës:** formulari i punëtorit kishte datë, lokacion, nënprojekt dhe pozicione të strukturuara. Dega e auditimit e kthen në një fushë teksti; administratori cakton lokacionin/nënprojektin, shton dhe klasifikon pozicionet, lidh çdo pozicion me artikullin e kontratës dhe aprovon sasitë. Çmimi merret nga snapshot-i i kontratës dhe nuk ndryshohet manualisht; aprovimi/finalizimi bllokohet kur mungon lidhja ose çmimi.
25. **Materialet/depoja:** Production ka 0 materiale dhe 0 lëvizje; moduli është admin-only dhe nuk ndryshohet qasja e punëtorëve. Trigger-i verifikon materialin aktiv, njësinë, stokun dhe administratorin, por pranonte çmim jo-zero të dërguar nga klienti dhe tabela lejonte UPDATE të drejtpërdrejtë të `current_stock`. Formulari i krijimit bënte dy shkrime të ndara (material + hyrje fillestare), duke rrezikuar rekord të pjesshëm. Migrimi pending e merr çmimin vetëm nga katalogu, kufizon UPDATE te çmimi/updated_at, ndalon INSERT direkt dhe përdor RPC atomike për materialin me stok fillestar. Lëvizjet historike nuk ndryshohen.
26. **Katalogu dhe çmimet e kontratës:** 4 projektet aktive kanë kontratë aktive të lidhur. Katalogu i punës ka 66 pozicione aktive; të 66 kanë burim katalogu dhe lidhje unike me kontratën aktive, pa dublikime të emrit/njësisë. Kontrata ka 67 pozicione dhe 67 mapping-e unike; një pozicion i kontratës nuk është aktiv në katalogun e punës. Nuk aktivizohet automatikisht, sepse kërkesa historike për numrin 65 nuk përputhet me gjendjen 66/67 dhe nuk ka autorizim për të ndryshuar katalogun/kontratën.
27. **Katalogët legacy:** `work_position_prices`, `project_position_prices`, `lot4_ferizaj_catalog` dhe `evo_contract_items` janë të mbrojtura me RLS admin-only; nuk përdoren drejtpërdrejt nga UI-ja e punëtorit. 121 rreshtat legacy të pakontraktuar mbeten të fshehur dhe nuk fshihen. `positions` është katalog kualifikimi pa çmime, jo listë kontraktuale; ruhet për lidhjet e kualifikimit.
28. **Financat e intervenimeve:** RPC-ja përdor mapping-un `evo_catalog_contract_mappings` dhe çmimet e `evo_contract_items`, jo tabelat legacy. Migrimi pending shton kontroll që projekti i raportit të jetë saktësisht projekti i caktuar nga drejtori dhe që rreshtat e analizës të përputhen me artikullin, njësinë dhe çmimin e snapshot-it kontraktual.
29. **Menaxhimi i kontratave:** ekziston RPC `evo_set_default_contract`, por ndërrimi i kontratës parazgjedhje prek vetëm projektet e reja; projektet ekzistuese ruajnë kontratën e tyre për të mos ndryshuar historikun. Nuk ka modul/UI në aplikacion për importimin e kontratës, hartëzimin e pozicioneve ose ri-caktimin e kontratës për projektet ekzistuese. Migrimi pending e bën ndërrimin e parazgjedhjes të pamundur nëse nuk ka mapping unik për çdo pozicion kontraktual. Aktualisht ekziston vetëm një kontratë aktive; kontratë e re dhe vendimi për projektet që do të kalojnë në të kërkojnë dokumentin dhe udhëzimin e drejtorit.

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

**Korrigjimi në migrimin pending:** hiqen politikat e leximit për punëtorët dhe zëvendësohen me policy vetëm për administratorin. Punëtori vazhdon të dërgojë raportin përmes API-së; API-ja kthen vetëm konfirmimin dhe ID-në e raportit, jo çmime ose total. Migrimi nuk është aplikuar në Production.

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

**Korrigjimi në migrimin pending:**
- Dërgimi dhe aprovimi i shpenzimeve lexojnë të dy `target_project_id`.
- Shtohet foreign key `target_project_id → projects.id` me `ON DELETE RESTRICT`, që projekti i referuar të mos fshihet dhe të mos mbetet lidhje e varur.
- Shtohen regression guards për të dy funksionet dhe integritetin e referencës.
- Kontrolli read-only në Production gjeti 4 detyra të lidhura me projekt dhe 0 referenca të prishura.

Në snapshot-in aktual ka 7 intervenime të mbyllura: 4 kanë projekt destinacion të lidhur dhe 3 historike nuk kanë `target_project_id`. Nuk u bë lidhje e hamendësuar; raportet e tyre financiare, nëse paraqiten për aprovim, duhet të mbeten për verifikim manual. U verifikuan 0 referenca të prishura për projektet/nënprojektet ekzistuese.

Ky korrigjim është vetëm në degën e auditimit; migrimi nuk është aplikuar në Production.

### 4.6 Mbrojtja e raporteve ditore dhe analizës së brendshme

U verifikua se SELECT i punëtorit mbi raportin e vet përfshinte `calculated_total`, ndërsa politika e `evo_work_report_intelligence_items` lejonte leximin e snapshot-eve të çmimeve dhe lidhjeve të kontratës. Këto të dhëna nuk duhet të jenë pjesë e panelit të punëtorit.

**Korrigjimi në migrimin pending dhe UI:**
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
- Migrimi i ri i snapshot-it të kontratës është pending dhe nuk është aplikuar në Supabase Production.
- Preview branch është izoluar me URL/keys sentinel; nuk ka deployment preview të krijuar në momentin e kontrollit.
- Branch protection, leaked-password protection dhe restore rehearsal mbeten pika të jashtme/manuale.

Ky inventar është burimi i rendit të auditimit. Gjetjet e reja shtohen me numër në vazhdim; nuk fshihen gjetjet e mëparshme dhe nuk shënohet asnjë modul si i përfunduar pa kontrollin e kodit, databazës dhe testit përkatës.


## 5. Korrigjimet GPON në degën e auditimit

- Punëtori dërgon vetëm tekst të lirë; API-ja cakton datën dhe projektin nga lidhjet ekzistuese. ID projekti, lokacioni, nënprojekti, pozicionet, çmimet dhe shënimet e review nuk kthehen te punëtori.
- Lista e punëtorit përmban vetëm raportet e veta, datën, tekstin dhe statusin.
- Administratori cakton lokacionin/nënprojektin dhe shton pozicione pas shqyrtimit të tekstit.
- Klasifikimi lidh pozicionin me `project_positions.contract_item_id` dhe çmimin nga kontrata aktive e projektit. Ndryshimi i emërtimit/njësisë e heq lidhjen e vjetër derisa të riklasifikohet.
- Çmimi shfaqet vetëm për administratorin dhe është read-only; aprovimi vendos `approved_unit_price` nga snapshot-i `unit_price` i kontratës.
- Aprovimi kërkon lokacion/nënprojekt dhe lidhje/çmim kontraktual për çdo pozicion; kolaudimi final bllokohet nëse ka pozicione të aprovuara pa mapping/çmim.
- Realtime përdor `evo_worker_gpon_report_feed`; tabelat burimore GPON dhe historiku nuk lexohen drejtpërdrejt nga punëtorët.
- Të gjitha këto janë në një migrim pending; nuk janë aplikuar në Supabase Production dhe nuk janë publikuar.
