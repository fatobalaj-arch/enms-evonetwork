# EVO Portable / Offline — arkitektura e implementimit

## Qëllimi
Të ofrohet një aplikacion Windows 10/11 që mund të niset nga USB ose të instalohet në PC dhe të mbajë funksionet operative të EVO-s kur interneti mungon. Versioni cloud (Vercel + Supabase) mbetet burimi qendror derisa versioni offline të kalojë testet dhe sinkronizimi të jetë provuar.

## Parimet që nuk negociohen
- Nuk ndryshohet skema apo të dhënat Production për të eksperimentuar me offline.
- Asnjë rresht ekzistues nuk zëvendësohet; çdo regjistrim lokal ka UUID të qëndrueshëm.
- API-të private dhe përgjigjet e tyre nuk futen në Service Worker cache.
- Asnjë Supabase service-role key, DB password ose sekret serveri nuk paketohet në aplikacion.
- Instalimi dhe autorizimi janë dy veprime të ndryshme: instaluesi mund të përgatitet pa rrjet; aktivizimi i parë kërkon verifikim online ose një paketë autorizimi offline të nënshkruar paraprakisht.
- Email/fjalëkalimi përdoren për hyrje, jo për të enkriptuar drejtpërdrejt databazën dhe kurrë nuk ruhen në USB si tekst.
- Kur USB hiqet, aplikacioni duhet të ndalojë shkrimet dhe të kërkojë mbyllje të sigurt; modaliteti i instaluar ruan DB në AppData të Windows, jo në diskun e sistemit të paqëndrueshëm.

## Arkitektura e rekomanduar
1. Desktop shell: Electron i paketuar me runtime-in brenda instaluesit (pa Node.js instalim nga përdoruesi). Alternativë Tauri mund të rivlerësohet pas provës së parë.
2. UI: ripërdorje graduale e UI/logjikës ekzistuese EVO; jo kopjim i verbër i faqes, sepse endpoint-et /api kërkojnë serverin cloud.
3. DB lokale: SQLite e enkriptuar me SQLCipher ose implementim ekuivalent të audituar. Çelësi mbahet nga Windows DPAPI/Electron safeStorage dhe kërkohet autentikim i përdoruesit; nuk ruhet si tekst.
4. Auth lokal: përdoruesit/rolet e sinkronizuara paraprakisht; hash i fjalëkalimit me Argon2id; administratorët kanë MFA kur online. Punëtori nuk merr kredencialet e administratorit.
5. Sync: outbox/event log me UUID, idempotency key, entity version, actor, timestamp, operation dhe payload. Dërgim me batch te endpoint-et e autentikuara ekzistuese; serveri verifikon JWT/rolin. Asnjë service-role key në klient.
6. Media: skedarët ruhen në dosje të menaxhuar, me checksum dhe manifest; sinkronizim i rifillueshëm.
7. Backup: snapshot i enkriptuar, checksum, rotacion, test rikthimi në DB të veçantë. USB nuk është kopja e vetme.

## Modulet që duhet të mbulohen
- Hyrja, profilet, rolet dhe përdoruesit.
- Projektet, ekipet, punëtorët dhe katalogu i pozicioneve.
- Raportet ditore, pozicionet/sasitë, mbyllja dhe miratimi.
- Instalimet/porositë, marrja përsipër atomike, statuset dhe historiku.
- Intervenimet, komentet, mbyllja dhe shpenzimet.
- Detyrat prioritare dhe njoftimet e drejtorit.
- Çmimet dhe raportet financiare vetëm për administratorin.
- Eksportet Excel, historiku, dokumentet dhe kopjet rezervë.
- Nuk përfshihen GIS ose Google Earth.

## Politika e konflikteve
- Krijimet: merge sipas UUID + idempotency key; kurrë mos krijo kopje të dytë.
- Eventet/historiku: append-only; nuk bëhet overwrite.
- Pozicionet e raportit: ndryshimet sinkronizohen si evente me version; konflikti kërkon zgjidhje të dukshme, jo last-write-wins të heshtur.
- Marrja përsipër e instalimit: vendim autoritativ në server kur online; offline shënohet si pretendim lokal në pritje dhe nuk paraqitet si rezervim i konfirmuar deri në sinkronizim.
- Fshirjet: tombstone me actor/time; asnjë fshirje fizike automatike.
- Çmimet/rolet: serveri është autoriteti; UI nuk mjafton si kontroll sigurie.

## Rrjedha e autorizimit
- Instaluesi nuk kërkon domosdoshmërisht email/fjalëkalim për të kopjuar programin.
- Në aktivizimin e parë, administratori verifikohet me Supabase Auth kur ka internet.
- Për vende pa rrjet, administratori krijon paraprakisht një offline activation bundle të nënshkruar, me skadim dhe kufi pajisjesh. Aplikacioni verifikon nënshkrimin me çelës publik të integruar.
- Në çdo nisje offline përdoret hyrja lokale; email/fjalëkalimi nuk dërgohen dhe nuk ruhen në logje.
- Humbja e USB-së nuk duhet të japë qasje: databaza e enkriptuar dhe autorizimi i pajisjes janë të detyrueshme.

## Rendi i zhvillimit
A. Inventarizim i tabelave, API-ve, auth, storage dhe rrjedhave UI (pa ndryshime në Production).
B. Modeli lokal dhe migrimet SQLite; teste për UUID, outbox, audit log.
C. Prototip desktop me login lokal dhe një modul pilot read/write në kopje testuese.
D. Adapterët e moduleve të tjera dhe ruajtja offline.
E. Sync server-side me idempotency, kontroll rolesh dhe raport konflikti.
F. Backup/restore, paketim USB + installer, nënshkrim instaluesi.
G. Teste Windows 10/11: pa internet, ndërprerje energjie, USB eject, dy PC, sinkronizim i përsëritur, konflikt, restore, role worker/admin.
H. Pilot me kopje testuese; vetëm pas aprovimit kalim gradual.

## Kriteret e pranimit
- Nisje nga USB dhe instalim PC pa kërkuar instalim manual Node.js.
- Punë reale pa internet në modulet e miratuara; mbyllje/rinisje pa humbje.
- Asnjë dublikatë pas sinkronizimit të përsëritur.
- Konfliktet shfaqen dhe zgjidhen në mënyrë të auditueshme.
- Punëtori nuk lexon çmime ose të dhëna administrative.
- Test i rikthimit të backup-it kalon.
- Production online mbetet i pandryshuar gjatë pilotit.

## Rreziqe të njohura
- Aplikacioni aktual është kryesisht HTML monolitik dhe endpoint-et e tij varen nga Vercel/Supabase; një Service Worker nuk e shndërron vetvetiu në sistem offline.
- Backup-i aktual mujor nuk përfshin vetvetiu Supabase Auth-managed data dhe Storage objects; duhet plan i plotë i rikuperimit.
- Një build që hapet pa internet nuk është provë se të gjitha veprimet janë offline.
