# ENMS – siguria, performanca dhe operimi

## Kontrollet e sigurisë të konfirmuara në kod

- Endpoint-et kryesore verifikojnë JWT-në me Supabase Auth dhe kontrollojnë profilin/rolin përpara veprimeve me privilegj.
- Çelësi service-role përdoret vetëm në funksionet server-side; mos e vendos në HTML, JavaScript të browser-it, logje ose dokumentacion.
- Tabelat e instalimeve kanë RLS aktive dhe privilegjet e drejtpërdrejta të roleve anon/authenticated janë revokuar në migrimet përkatëse.
- Pretendimi i instalimit dhe i detyrave prioritare përdor funksione atomike në databazë për të shmangur marrjen e së njëjtës porosi nga dy punëtorë.
- Service worker nuk ndërhyn në kërkesat `/api/*`; navigimi ka fallback offline të kufizuar.
- Përgjigjet e API-së vendosin `Cache-Control: no-store` në endpoint-et që trajtojnë të dhëna private.

## Kujdes / punë të mbetura

1. **UI monolitike:** `index.html` është rreth 240 KB dhe mban shumë logjikë në një skedar. Kjo e bën më të vështirë mirëmbajtjen dhe rrit rrezikun e gabimeve gjatë ndryshimeve. Ndarja duhet bërë me hapa të vegjël, jo me zhvendosje masive.
2. **Backup dhe rikthimi:** workflow mujor përfshin PostgreSQL roles/schema/data, Auth user records me metadata/identities dhe Storage bucket configuration/objects. Ai krijon SHA-256 checksums, ruan artifact 90 ditë dhe dërgon email (arkivi bashkëngjitet deri në 17 MB; përndryshe dërgohet linku i Actions run). Auth password hashes nuk eksportohen; përdoruesve të rikthyer mund t'u duhet reset i fjalëkalimit. Restore rehearsal në projekt të veçantë nuk është kryer ende, prandaj DR nuk është verifikuar.
3. **Varësitë:** `package.json` përdor versione semver dhe aktualisht nuk ka lockfile në depo. Për riprodhueshmëri, vendoset lockfile pasi të zgjidhet një menaxher paketash dhe versionet të testohen.
4. **Testimi:** kontrolli aktual mbulon sintaksën e API-së dhe JavaScript inline në HTML. Ai nuk zëvendëson testet funksionale/E2E për hyrjen, rolet, instalimet dhe raportet.
5. **Vëzhgimi:** duhet kontroll periodik i gabimeve runtime dhe i dështimeve të backup-it; një deployment READY nuk provon që të gjitha rrjedhat e punës funksionojnë.

## Rregulla për performancë

- Mos cache-o përgjigje private ose `/api/*` në service worker.
- Përdor query me kolona të nevojshme dhe kufij/paginim për listat e mëdha.
- Mbaj indekset për kolonat e filtrimit, lidhjes dhe renditjes; ndryshimet bëhen me migrime të reja.
- Mos ngarko të dhëna administrative në panelin e punëtorit.
- Mos e ndaj apo optimizo UI-në pa krahasuar funksionet para/pas.

## Procedura e publikimit

1. Kontrollo ndryshimet dhe commit-in e synuar.
2. Ekzekuto kontrollin sintaksor.
3. Publiko fillimisht sipas rrjedhës së Vercel dhe kontrollo statusin BUILDING → READY/ERROR.
4. Verifiko faqen kryesore dhe endpoint-et pa ekspozuar të dhëna private.
5. Testo hyrjen me llogari testuese, panelin e punëtorit dhe veprimet kryesore.
6. Mos apliko migrime në prodhim pa kontrolluar nëse janë aplikuar më parë dhe pa plan kthimi.

## Backup

Backup-i mujor mbulon PostgreSQL roles/schema/data, Auth user records (metadata/identities) dhe Storage bucket configuration/objects. Përfshin checksums SHA-256, artifact 90-ditor në GitHub Actions dhe njoftim me email. Auth password hashes nuk eksportohen; pas rikthimit mund të kërkohet reset i fjalëkalimeve. Sekretet nuk përfshihen dhe duhet të ruhen veçmas në menaxher të sigurt. Deri në kryerjen dhe dokumentimin e restore test-it në projekt të izoluar, ky backup nuk konsiderohet plan i verifikuar disaster recovery.


## Përditësim i auditimit – 20.11.2026

- Tabela `public.evo_intervention_events` u kalua në akses vetëm për `service_role`. U hoq politika që lejonte çdo përdorues të autentikuar të lexonte të gjitha eventet, si dhe privilegjet e drejtpërdrejta `SELECT`/`INSERT` për `authenticated` dhe `anon`.
- Migrimi i prodhimit: `20261120170608_secure_legacy_intervention_events_service_role_only`; i njëjti migrim është versionuar në `supabase/migrations/` në Git.
- Verifikimi i privilegjeve konfirmoi se 13 tabelat service-role-only nuk kanë asnjë privilegj të drejtpërdrejtë për `anon` ose `authenticated`. Këto tabela kanë 91 privilegje për `service_role`; RLS pa policy në to është qëllimshëm dhe nuk duhet “rregulluar” duke shtuar politika të gjera.
- Auditimi i funksioneve SECURITY DEFINER nuk gjeti asnjë funksion të tillë të ekzekutueshëm nga `PUBLIC`, `anon` ose `authenticated`.
- Quality gate tani ekzekuton edhe `node scripts/check-regressions.cjs`, përveç kontrolleve sintaksore. Regression guards kontrollojnë JWT, profilin aktiv, ndarjen admin/worker, pronësinë e intervenimit dhe përdorimin e RPC-së atomike të përfundimit.
- Për commit-in e kontrolluar, EVO quality gate dhe ENMS quality gates përfunduan me SUCCESS; Vercel Production u konfirmua READY.
- Mbeten për t'u kryer nga pronari: leaked-password protection në Supabase Auth dhe mbrojtja e degës `main` me status checks të detyrueshme. Organizata Supabase është në planin Free; leaked-password protection kërkon plan Pro ose më të lartë. Lidhja aktuale GitHub nuk jep leje administrative për ta lexuar/ndryshuar branch protection.
- Nuk është kryer ende test E2E me llogari reale admin/worker; READY dhe CI green nuk e zëvendësojnë këtë provë.
