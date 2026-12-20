# EVO CORE — Blueprint i plotë pa kosto shtesë

## Misioni
EVO CORE është shtresa qendrore e inteligjencës dhe administrimit të EVO Network. Duhet të funksionojë brenda infrastrukturës ekzistuese dhe pa API/abonime të reja me pagesë. Nuk varet nga një model AI i jashtëm: komandat bazë, auditimet, llogaritjet dhe politikat ekzekutohen deterministikisht në server.

## Parimet e panegociueshme
- Zero kosto shtesë: përdor vetëm GitHub Actions, Vercel dhe Supabase tashmë të konfiguruara, brenda kuotave ekzistuese. Çdo funksion që mund të rrisë përdorimin duhet të ketë kufij dhe të mos aktivizohet nëse rrezikon tarifim.
- Pa ndryshime të heshtura: çdo komandë jep interpretimin, objektet e prekura, ndikimin, rrezikun dhe planin e rikthimit përpara konfirmimit.
- Ndarje e qartë: leximi/analiza, propozimi, ekzekutimi dhe verifikimi janë hapa të veçantë.
- Autorizim server-side: vetëm drejtori/owner i autorizuar; kurrë mos beso rolin e dërguar nga shfletuesi.
- Financat janë të mbrojtura: çmimet, kontratat, pagat, raportet e aprovuara dhe snapshots nuk rishkruhen automatikisht.
- Idempotencë, audit trail dhe kontroll revision për çdo mutacion.
- Asnjë SQL i gjeneruar nga tekst i lirë; komandat lidhen me veprime të regjistruara dhe validuara.
- Nëse inteligjenca opsionale mungon, EVO vazhdon normalisht me rregulla deterministike.

## Modulet që duhet të mbulojë
1. Qendra e komandave në shqip: kupton qëllimin, entitetin, filtrat dhe veprimin; kërkon sqarim kur ka paqartësi.
2. Operacionet: projekte, instalime, intervenime/prioritete, raporte ditore, katalog pozicionesh, materiale, kolaudim.
3. Kontratat dhe financat: lidhjet projekt-kontratë, 65 pozicionet e kontratës, sasi, snapshots, të hyra, shpenzime dhe paga; vetëm me verifikime të forta.
4. Punëtorët dhe qasja: diagnostikim llogarish/rolesh dhe dukshmërisë; asnjë ndryshim i roleve, kredencialeve ose politikave pa autorizim të veçantë.
5. Analitika: progres, krahasime periudhash, gabime, dublikime, referenca të humbura, mospërputhje financiare.
6. Monitorimi dhe alarmet: kontrolle me intervale të kufizuara brenda kuotave ekzistuese; pa polling të panevojshëm.
7. Qeverisja: histori të pandryshueshme, aprovim, rollback i sigurt, eksport dhe procedurë rikuperimi.

## Arkitektura e propozuar
- Command Gateway: normalizon shqipen, klasifikon intent-in nga një katalog i mbyllur, validon parametrat dhe kthen plan veprimi të strukturuar.
- Domain adapters: një adapter për çdo modul me schema input/output, policy check, dry-run dhe execute.
- Read models: lexime të kufizuara, të faqëzuara, pa ekspozim të sekreteve ose çmimeve në pamjet e punëtorëve.
- Policy engine: lejet, kufijtë e veprimit, bllokimet financiare dhe kërkesat e konfirmimit.
- Approval executor: ekzekuton vetëm planin e konfirmuar, me revision precondition dhe idempotency key.
- Audit ledger: kush, çfarë, pse, para/pas, rezultat, lidhje me kërkesën dhe identifikuesin e rollback.
- Verification engine: rilexon gjendjen pas veprimit dhe raporton suksesin vetëm kur DB e konfirmon.

## Modeli i komandës
Çdo kërkesë kthehet në objekt me: intent, domain, operation, target, filters, parameters, risk, requires_confirmation, expected_revision, idempotency_key. Nuk lejohet ekzekutim kur mungon target-i, parametrat, leja ose validimi.

## Fazat e zbatimit
### Faza 0 — inventarizim dhe kufizime
Inventarizo endpoint-et, tabelat, RLS, funksionet SQL, cron-et dhe kuotat. Krijo hartë të burimit të së vërtetës për secilin modul. Asnjë shkrim në DB.
### Faza 1 — Command Gateway + audit
Komanda shqip për pyetje dhe kontrolle vetëm-lexim, planifikim i strukturuar, historik i kërkesave. Teste për keqkuptime, autorizim dhe inpute keqdashëse.
### Faza 2 — adapterët vetëm-lexim
Përfundo adapterët për çdo modul dhe raporte analitike, me pagination, filtra dhe kufij.
### Faza 3 — veprimet jo-financiare me miratim
Shto krijim/përditësim vetëm për entitete të sigurta, me preview, revision, idempotency, audit dhe rollback të testuar.
### Faza 4 — financat me kontrolle të dyfishta
Vetëm pas pajtimit të të dhënave dhe testeve: propozime për lidhje kontratash/pozicionesh; miratim i veçantë për çmime, raporte të aprovuara dhe paga. Asnjë rillogaritje retroaktive automatike.
### Faza 5 — monitorim, rikuperim dhe testim real
Teste E2E me llogari testuese të autorizuara, rikuperim nga backup, kufij të kuotave dhe verifikim të drejtorit/punëtorit.

## Jashtë objektivit
- Asnjë planifikim ditor i ekipeve ose automjeteve.
- Asnjë funksion i ri që ndryshon rrjedhën e raportimit ditor.
- Asnjë cenim i llogarive, roleve, RLS, dukshmërisë së projekteve, kontratave, çmimeve, raporteve të aprovuara apo pagave.
- Asnjë shërbim AI/API/abonim i ri me pagesë.

## Kriteret e pranimit
- Komanda në shqip kuptohet edhe me variante të zakonshme të shkrimit; pa intent të sigurt kërkon sqarim.
- Çdo komandë shfaq objektivin dhe ndikimin para ekzekutimit.
- Çdo shkrim është i autorizuar, idempotent, i audituar dhe i verifikueshëm.
- Rollback provohet në ambient jo-production.
- Të gjitha testet ekzistuese kalojnë; smoke tests reale me drejtor/punëtor kalojnë.
- Kosto shtesë zero dhe asnjë deploy automatik në Production para miratimit.
