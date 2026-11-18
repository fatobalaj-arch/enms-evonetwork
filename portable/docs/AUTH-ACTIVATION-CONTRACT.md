# EVO Portable — kontrata e autentikimit dhe aktivizimit

## Sjellja ekzistuese e EVO online (e verifikuar në main)
- Hyrja e punëtorit pranon emër ose email dhe fjalëkalim.
- Emri i punëtorit zgjidhet në server dhe duhet të përputhet me saktësisht një profil aktiv.
- Llogaritë e punëtorëve krijohen nga administratori; fjalëkalimi fillestar ka së paku 8 karaktere.
- Punëtorët kanë role të kufizuara dhe përgjigjja e profilit të tyre nuk përmban fushat private të administratorit.
- API online përdor sekretin e Supabase vetëm në server. Ky sekret nuk duhet të kopjohet në aplikacionin desktop.

## Rregulli për EVO Portable
1. Hyrja lokale pranon emrin e punëtorit ose emailin, njësoj si përvoja online.
2. Administratori aktivizon pajisjen dhe zgjedh cilat llogari mund të punojnë në atë pajisje. Paketa e aktivizimit është e nënshkruar nga serveri dhe verifikohet me çelës publik të integruar në aplikacion.
3. Në aktivizim shkarkohen vetëm përdoruesit aktivë dhe të dhënat që roli ka të drejtë t'i shohë.
4. Çdo përdorues lokal ka hash Argon2id të fjalëkalimit të tij. Fjalëkalimi nuk dërgohet në tekst të hapur në USB dhe nuk përdoret si çelës i bazës.
5. Çelësi i SQLCipher mbrohet veçmas me Windows DPAPI/Credential Locker ose mekanizëm ekuivalent të verifikuar. Nëse pajisja humbet, aktivizimi mund të revokohet kur ajo lidhet përsëri.
6. Për pajisje që nuk janë aktivizuar më parë, hyrja e parë kërkon internet. Përjashtimi offline bëhet vetëm me paketë aktivizimi të lëshuar paraprakisht nga administratori.
7. Nëse llogaria çaktivizohet online, pajisja e mëson këtë në sinkronizimin e ardhshëm. Për përdorim pa internet duhet politikë e qartë skadimi e aktivizimit; mos pretendo revokim të menjëhershëm offline.

## Çështje që kërkojnë vendim teknik para prodhimit
- Afati i aktivizimit offline dhe sa kohë lejohet punë pa kontroll online.
- Si transferohet autorizimi i një punëtori në pajisje të re pa ekspozuar kredencialet e administratorit.
- Si trajtohen pajisjet e përbashkëta me disa punëtorë dhe dalja automatike nga sesioni.
- Rrotullimi i çelësave, humbja e USB-së dhe rikthimi i backup-it.

## Teste të detyrueshme
- Emër i saktë, emër i dyfishtë, email, fjalëkalim i gabuar, llogari joaktive.
- Punëtor nuk mund të hapë çmimet/financat edhe duke manipuluar UI-në.
- Fjalëkalimet dhe çelësat nuk shfaqen në log, konfigurim, backup të pambrojtur ose USB.
- Aktivizim i revokuar: refuzohet në sinkronizimin e radhës dhe sipas politikës së skadimit.
\n## Gjendja e implementimit\nKodi i verifikimit Ed25519, kontrolli i skadimit, importi transaksional i përdoruesve dhe bllokimi i hyrjes pa aktivizim janë implementuar në `src/activation.js` dhe `src/main.js`. Aplikacioni kërkon çelës publik të besuar nga `activation-public.pem` në resources ose nga konfigurimi i procesit. Përpara përdorimit real duhet vendosur çelësi publik zyrtar dhe të ndërtohet shërbimi privat i lëshimit të paketave; çelësi privat nuk duhet të jetë kurrë në aplikacion ose në repository.\n