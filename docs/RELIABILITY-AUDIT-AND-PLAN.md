# ENMS – auditimi i qëndrueshmërisë dhe plani i forcimit

Përditësuar: 2026-11-17

## Përmbledhje ekzekutive

ENMS është aplikacion aktiv me frontend statik, API serverless në Vercel dhe PostgreSQL/Supabase. Publikimi i suksesshëm nuk është provë e funksionimit të të gjitha rrjedhave. Ky dokument ndan kontrollet e kryera nga punët që ende kërkojnë zbatim ose verifikim.

## Gjetje të verifikuara

| Fusha | Gjendja | Evidenca / kufizimi |
|---|---|---|
| Publikimi | READY në kontrollin e fundit | Vercel deployment status; kërkon test funksional pas publikimit |
| Frontend | Ende një bundle i madh | `assets/app.js` rreth 200 KB; nxjerrja nga HTML nuk është modularizim i plotë |
| API | Endpoint-e të ndara | Duhet auditim endpoint-për-endpoint i roleve, validimit dhe kufijve |
| Database | RLS aktive në tabelat kryesore të kontrolluara | RLS aktive nuk provon vetvetiu se çdo policy është e saktë |
| Backup | Mbulim i zgjeruar; restore i paprovuar | Workflow eksporton PostgreSQL roles/schema/data, Auth user metadata/identities dhe Storage buckets/objects; password hashes dhe sekretet nuk përfshihen. Artifact 90 ditë + checksums SHA-256; restore rehearsal ende mungon |
| CI | Kontroll sintakse | Më parë nuk kontrollonte `assets/app.js`; ky boshllëk adresohet në këtë ndryshim |
| Runtime | Një grup gabimesh në 24 orët e kontrolluara | `IDENTITY_REQUIRED` në `/api/installations`; ky është refuzim validimi për rresht pa identifikues të mjaftueshëm |
| Dependencies | Pa lockfile në depo në kontrollin e kryer | Duhet vendosur menaxher paketash dhe lockfile pas testimit të instalimit/build-it |

## Ndryshimi i sigurt në këtë fazë

- Zgjeron kontrollin CI që të kontrollojë të gjithë JavaScript-in në `api/` dhe `assets/`, përfshirë bundle-in e browser-it dhe service worker.
- Kontrollon që skriptet lokale të referuara nga `index.html` ekzistojnë.
- Kontrollon JSON konfigurimet dhe skriptet inline.
- Nuk prek skemën, të dhënat, llogaritë, instalimet ose raportet.

## Plan i detyrueshëm i zbatimit

### 1. Siguria dhe autorizimi
- Inventarizo çdo endpoint dhe çdo veprim të tij.
- Verifiko JWT, statusin aktiv, rolin dhe pronësinë e rekordit për çdo veprim.
- Verifiko politikat RLS me role anon/authenticated dhe përdorues testues të ndarë admin/worker.
- Kontrollo CORS, headers, input validation, rate limits, log redaction dhe sekretet.
- Mos e ekspozo service-role key në browser ose logje.

### 2. Backup dhe rikthim
- Mbaj dump-in ekzistues PostgreSQL si një shtresë, jo si kopje të plotë.
- Workflow mujor tashmë eksporton Auth user records/metadata/identities dhe Storage bucket configuration/objects me kredenciale server-side.
- Ruaj backup-et të enkriptuara në lokacion të pavarur nga projekti primar; mos i vendos në Git.
- Dokumento rikthimin e DB, Auth dhe Storage në projekt të izoluar.
- Kryej restore rehearsal në projekt të izoluar; verifiko numrat, checksums, hyrjen e përdoruesve (me reset të fjalëkalimeve kur duhet) dhe qasjen te objektet para se të quhet DR i verifikuar.
- Mos ruaj apo dërgo fjalëkalime të përdoruesve; rikthimi i Auth duhet të ndjekë mekanizmin e mbështetur nga Supabase dhe procesin e rivendosjes së fjalëkalimit.

### 3. Modularizimi i frontend-it
- Ruaj sjelljen aktuale si baseline.
- Nxirr modulet një nga një: auth/session, dashboard, installations, reports, priority tasks.
- Përdor kontrata të qarta për state dhe API; mos krijo globals të reja pa nevojë.
- Çdo modul të kalojë kontrollet para bashkimit; mos bëj rishkrim të plotë në një hap.

### 4. Testet dhe performanca
- Shto teste unit/integration për validimin dhe logjikën e API-së.
- Shto E2E për login/logout, rolet, krijim/publikim/claim/edit/status të instalimeve dhe raportet.
- Testo konfliktin e dy punëtorëve që tentojnë të marrin të njëjtën porosi.
- Testo listat me volum realistik, paginimin, indekset dhe kohët e përgjigjes.
- Testet me të dhëna sintetike në projekt testues; jo në prodhim.

### 5. Publikimi
- PR dhe preview për çdo ndryshim.
- CI green para merge.
- Verifiko Preview, pastaj Production READY.
- Smoke test me llogari testuese; nuk mjafton HTTP 200.
- Migrime vetëm përmes migration files, me kontroll të gjendjes dhe plan rikthimi.

## Kufizime të auditimit

Ky është auditim teknik i kodit dhe konfigurimit të dukshëm, jo penetration test i certifikuar. Nuk u krye test i plotë E2E me kredenciale reale dhe nuk u krye restore në mjedis të izoluar. Nuk duhet të pretendohet se këto fusha janë të përfunduara derisa provat përkatëse të ekzistojnë.


## Rregulli i detyrueshëm kundër përsëritjes së defekteve (2026-11-20)

Çdo ndryshim në `main` kalon kontrollet automatike të CI për sintaksën dhe invariantet e EVO-s. CI është filtër minimal regresioni; nuk zëvendëson testet e integrimit, testet me role të ndara ose provën reale në UI.

### Procedura për çdo defekt

1. Regjistro defektin një herë me modul, simptomë, shkakun e verifikuar, provën riprodhuese dhe commit-in që e zgjidh.
2. Para ndryshimit, kontrollo kodin aktiv, skemën/migrimet dhe rrjedhën e lidhur. Mos krijo zgjidhje të dytë pa verifikuar të parën.
3. Shto test regresioni që dështon para rregullimit dhe kalon pas tij. Për çështje databaze, përdor migrim të ri, të ripërsëritshëm vetëm kur është projektuar shprehimisht si i tillë; kontrollo gjendjen para aplikimit.
4. Ruaj ndarjen e moduleve dhe privilegjet. Mos përdor të dhëna të prodhimit për prova destruktive; testet e integrimit kryhen në mjedis të izoluar ose me transaksione rollback.
5. Kërko CI të gjelbër për commit-in e saktë. Nëse dështon, ndalo publikimin dhe rregullo shkakun.
6. Pas publikimit, verifiko SHA/commit-in, statusin Production, përgjigjen e faqes dhe gabimet runtime. HTTP 200 ose READY nuk quhet provë e plotë funksionale.
7. Mbylle defektin vetëm kur evidenca, testi, migrimi (nëse ka) dhe verifikimi pas publikimit janë të dokumentuara. Nëse testi real UI nuk mund të kryhet nga mjetet, shënoje qartë si të pakryer dhe kërko verifikim nga përdoruesi.

### Invariantet e mbuluara nga quality gate

- Raportet e zakonshme ditore nuk lexojnë raportet me `source_intervention_task_id`.
- Arkivi i intervenimeve lexon vetëm raportet me lidhje burimore te intervenimi.
- Totali i intervenimeve merret nga libri i veçantë financiar i intervenimeve.
- Çmimet financiare në regjistrin e intervenimeve shfaqen vetëm për administratorin.
- Arkivimi është idempotent për të njëjtin intervenim; FDB ruan tarifën e konfirmuar 2,10 €/copë.

### Kufizimet që mbeten të qarta

- Quality gate statik nuk provon RLS, autorizimin në çdo endpoint, sjelljen e browser-it ose testimin real me llogari punëtori/administratori.
- Nuk ka test restore të plotë të DB + Auth + Storage të dokumentuar në këtë ndryshim.
- Asnjë modul nuk etiketohet 100% funksional pa prova funksionale përkatëse.


## Rregulli i detyrueshëm kundër përsëritjes së defekteve (2026-11-20)

Çdo ndryshim në `main` kalon kontrollet automatike të CI për sintaksën dhe invariantet e EVO-s. CI është filtër minimal regresioni; nuk zëvendëson testet e integrimit, testet me role të ndara ose provën reale në UI.

### Procedura për çdo defekt

1. Regjistro defektin një herë me modul, simptomë, shkakun e verifikuar, provën riprodhuese dhe commit-in që e zgjidh.
2. Para ndryshimit, kontrollo kodin aktiv, skemën/migrimet dhe rrjedhën e lidhur. Mos krijo zgjidhje të dytë pa verifikuar të parën.
3. Shto test regresioni që dështon para rregullimit dhe kalon pas tij. Për çështje databaze, përdor migrim të ri, të ripërsëritshëm vetëm kur është projektuar shprehimisht si i tillë; kontrollo gjendjen para aplikimit.
4. Ruaj ndarjen e moduleve dhe privilegjet. Mos përdor të dhëna të prodhimit për prova destruktive; testet e integrimit kryhen në mjedis të izoluar ose me transaksione rollback.
5. Kërko CI të gjelbër për commit-in e saktë. Nëse dështon, ndalo publikimin dhe rregullo shkakun.
6. Pas publikimit, verifiko SHA/commit-in, statusin Production, përgjigjen e faqes dhe gabimet runtime. HTTP 200 ose READY nuk quhet provë e plotë funksionale.
7. Mbylle defektin vetëm kur evidenca, testi, migrimi (nëse ka) dhe verifikimi pas publikimit janë të dokumentuara. Nëse testi real UI nuk mund të kryhet nga mjetet, shënoje qartë si të pakryer dhe kërko verifikim nga përdoruesi.

### Invariantet e mbuluara nga quality gate

- Raportet e zakonshme ditore nuk lexojnë raportet me `source_intervention_task_id`.
- Arkivi i intervenimeve lexon vetëm raportet me lidhje burimore te intervenimi.
- Totali i intervenimeve merret nga libri i veçantë financiar i intervenimeve.
- Çmimet financiare në regjistrin e intervenimeve shfaqen vetëm për administratorin.
- Arkivimi është idempotent për të njëjtin intervenim; FDB ruan tarifën e konfirmuar 2,10 €/copë.

### Kufizimet që mbeten të qarta

- Quality gate statik nuk provon RLS, autorizimin në çdo endpoint, sjelljen e browser-it ose testimin real me llogari punëtori/administratori.
- Nuk ka test restore të plotë të DB + Auth + Storage të dokumentuar në këtë ndryshim.
- Asnjë modul nuk etiketohet 100% funksional pa prova funksionale përkatëse.


## Verifikim dhe forcim i sigurisë së raporteve (2026-11-20)

U aplikuan dhe u regjistruan migrimet:
- `20261120122830_secure_reporting_views_with_invoker_rls_20261120`
- `20261120122941_restrict_contract_default_rpc_with_admin_rls_20261120`
- `20261120123001_grant_admin_check_for_invoker_rpc_20261120`
- `20261120123300_make_public_admin_helper_security_invoker`

Pesë pamjet e raporteve u kaluan në `security_invoker=true`. U dhanë privilegje vetëm SELECT mbi tabelat e artikujve për rolin authenticated, me RLS ekzistuese për administratorin dhe punëtorin. U shtua politika e leximit të rreshtave të vet për punëtorin në `project_work_entries`.

RPC `evo_set_default_contract` dhe kontrolluesi `public.is_admin()` u kaluan në SECURITY INVOKER. Shkrimet e kontratës aktive tani mbrohen nga politika admin-only në `evo_contract_settings` dhe `evo_contract_default_history`.

Provat me role të simuluara në transaksione rollback:
- Punëtori: 6 raporte të veta, 6 artikuj GPON të vet; 0 rreshta të punëtorëve të tjerë.
- Administratori: 18 artikuj raportesh pune dhe 75 artikuj GPON.
- RPC e kontratës: thirrja e administratorit ktheu success; punëtori u refuzua nga kontrolli i rolit.
- Asnjë ndryshim i qëndrueshëm i kontratës ose i projekteve nuk u bë nga testet (rollback).

Gjetjet INFO për 12 tabela me RLS pa politika u lanë pa politika të reja, sepse verifikimi i privilegjeve konfirmoi se `anon` dhe `authenticated` nuk kanë privilegje CRUD mbi ato tabela. Këto tabela nuk janë të ekspozuara përmes Data API me privilegje direkte.

**Mbetet jashtë mundësive të migrimeve SQL:** aktivizimi i Supabase Auth Leaked Password Protection. Duhet aktivizuar te Dashboard > Authentication > Settings > Password Security > Leaked password protection. Deri atëherë, kjo gjetje mbetet e hapur.


## Tarifa e bashkuar e instalimit (2026-11-20)

U konfirmua nga drejtori që pozicionet kontraktuale 42.0 dhe 43.0 përbëjnë së bashku **një instalim të vetëm**. Tarifa përfundimtare është **39,50 € për instalim** (jo 39,50 € për secilin pozicion).

Migrimi `20261120124000_combine_installation_positions_42_43_tariff_3950.sql`:
- E ruan pozicionin 42.0 si artikullin përfaqësues të instalimit të plotë dhe vendos tarifën 39,50 € për njësi konsumator.
- E ruan përshkrimin se tarifa bashkon pozicionet 42.0 + 43.0.
- Ndryshon trigger-in e faturimit që për çdo instalim të përfunduar të krijojë vetëm një rresht `42.0+43.0`, sasi 1, çmim 39,50 €.
- Rreshtat e vjetër 42.0 dhe 43.0 shënohen `void` dhe ruhen për audit; nuk fshihen.
- Backfill idempotent për instalimet e përfunduara ekzistuese.

Verifikimi pas migrimit:
- 7 instalime të përfunduara = 7 rreshta aktivë.
- Çdo rresht ka sasi 1 dhe çmim 39,50 €.
- Totali aktiv: 276,50 €.
- 14 rreshtat e vjetër me ndarje 42.0/43.0 ruhen si histori `void`.
- Shtohen regression guards për tarifën, bashkimin, backfill-in dhe parandalimin e faturimit të dyfishtë.

Pozicioni 43.0 mbetet në katalogun e kontratës si përshkrim origjinal; nuk përdoret më si rresht i dytë faturimi për instalimin e plotë.


## Status i ri i verifikimit – 20.11.2026

### Të integruara
- Migrimi `20261120170608_secure_legacy_intervention_events_service_role_only.sql` është aplikuar në Supabase dhe është ruajtur në Git. Tabela e eventeve të vjetra të intervenimeve tani është vetëm për `service_role`; u hoq leximi i gjerë për çdo përdorues të autentikuar.
- Verifikimi i databazës: 13 tabela të dizajnuara për përdorim vetëm nga `service_role` kanë 0 privilegje direkte për `anon`/`authenticated`.
- Quality gate `evo-quality-gate.yml` ekzekuton testet e regresionit nga `scripts/check-regressions.cjs`, përfshirë JWT, profilin aktiv, ndarjen admin/worker, pronësinë e intervenimit dhe RPC-në atomike të përfundimit.
- Për commit-in `df6c55474d9440c2530f0f4f681351d93317df56`: EVO quality gate SUCCESS, ENMS quality gates SUCCESS, Vercel Production READY.
- Kontrolli i runtime errors për 24 orët e fundit nuk ktheu gabime.

### Gjetje / veprime që mbeten
- Supabase Security Advisor vazhdon të raportojë `auth_leaked_password_protection` WARN. Organizata Supabase është në planin Free; funksioni kërkon Pro ose më të lartë. Pas përmirësimit të planit, pronari duhet ta aktivizojë te Supabase Dashboard → Authentication → Settings → Password Security → Leaked password protection. Ky konfigurim nuk mund të ndryshohet nga SQL migration.
- GitHub `main` është `protected=false`. Duhet branch protection me required status checks për `EVO quality gate` dhe `ENMS quality gates`. Lidhja aktuale nuk ka leje administrative për këtë konfigurim.
- Testimi real me dy llogari të ndara (admin dhe worker) në telefon nuk është kryer nga kjo seancë.
- CI është filtër regresioni; pa branch protection, një push direkt në `main` mund të nisë deployment pavarësisht rezultatit të workflow. Mos e quaj publikimin të bllokuar automatikisht derisa required checks të jenë konfiguruar.


### Prova e autorizimit në databazë (20.11.2026)

Testet u kryen me `SET LOCAL ROLE authenticated` dhe pretendimin e identitetit në transaksione `ROLLBACK`; nuk u ndryshuan të dhëna:
- Punëtori i testit nuk lexoi asnjë rresht nga financat e projekteve, pagesat, financat e intervenimeve, faturimi, artikujt e kontratës ose çmimet e pozicioneve (0 rreshta në secilën tabelë).
- Administratori lexoi të dhënat e lejuara: 6 finance projektesh, 1 finance intervenimi, 1 rresht artikujsh finance intervenimi, 22 hyrje faturimi, 67 artikuj kontrate dhe 74 çmime pune.
- Pamja `evo_worker_gpon_report_items` ktheu vetëm 69 artikuj për punëtorin e testit; pamjet administrative të artikujve kthyen 0 për punëtorin. Për administratorin, pamjet administrative kthyen 18 artikuj pune dhe 75 artikuj GPON.
- `has_table_privilege` konfirmoi: `anon=false`, `authenticated=false`, `service_role=true` për leximin e `evo_intervention_events`.
- Inventari i funksioneve SECURITY DEFINER nuk gjeti asnjë funksion publik të ekzekutueshëm nga `PUBLIC`, `anon` ose `authenticated`.

Këto janë prova SQL të RLS/privilegjeve dhe jo testim real të hyrjes në aplikacion nga telefoni. Testi E2E me kredenciale të ndara admin/worker mbetet i hapur.


## Mobile drawer scroll/footer correction (2026-11-30)

- Clean branch based on current `main` commit `d36e75216cd17ebc72e1d66f73d03979b76f1f86`: `fix/mobile-drawer-scroll-footer`.
- Sidebar brand image was replaced by a compact text brand with a close control.
- Mobile sidebar uses viewport-bounded height; navigation list scrolls independently; footer and logout remain flex-fixed and visible.
- Added close behavior for the drawer button, Escape key, and overlay.
- Removed duplicate admin “Shto instalime” action and repeated explanatory copy on the installation page; preserved the primary add form, refresh, and cycle reset actions.
- Frontend asset version: `app.js?v=70`; service-worker cache: `evo-shell-v18`.
- Static checks performed after edits: no duplicate HTML IDs; JavaScript syntax passes; CSS braces balance; header and mobile navigation markup each occur once; duplicate add button markup absent.
- Deployment build and served-source verification must be recorded before this change is considered ready. Real mobile admin/worker interaction remains a required manual test before merge/production.


### Regression guard maintenance (2026-11-30)

During the post-change audit, the existing regression script was found to contain three stale/incorrect assertions: the old dashboard-route expectation, a unit-key regex missing a literal plus, and case-sensitive/incorrect SQL matching (including unescaped function parentheses). These were corrected to match the current role-based dashboard and actual SQL source without weakening the underlying safety checks. The source-backed regression assertions were then executed against 15 repository fixtures; all nine regression sections passed. GitHub Actions reruns on the PR commit must also pass before merge.
