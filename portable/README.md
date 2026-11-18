# EVO Portable — zhvillim

Ky folder përmban implementimin e veçantë të aplikacionit Windows offline. Nuk është pjesë e deploy-it web në Vercel dhe nuk duhet të publikojë ose të migrojë Production.

## Prototipi aktual
- Konfigurim fillestar Electron për Windows x64 me target installer (NSIS) dhe portable executable.
- Proces kryesor i izoluar, preload me API të kufizuar dhe CSP pa lidhje rrjeti nga renderer-i.
- Ndërfaqe fillestare hyrjeje në shqip.
- Shtresë fillestare për databazë SQLCipher dhe autentikim lokal Argon2id.
- Skema SQLite local-first, outbox, audit log, konfliktet dhe aktivizimi i pajisjes.\n- Repository lokal me autorizime sipas rolit dhe ndarje të të dhënave financiare.\n- Radhë sinkronizimi me ID të qëndrueshme idempotence, retry dhe gjendje konflikti.

## Statusi — jo gati për përdorim operativ
Ky është prototip teknik i hyrjes dhe bazës së sigurisë, jo aplikacioni i plotë EVO. Ende nuk janë implementuar:
- lidhja e çelësit publik real të administratorit/serverit për verifikimin e paketave (kodi i verifikimit dhe importit është implementuar, por çelësi zyrtar ende mungon);
- menaxhimi i çelësit për USB që bartet mes PC-ve (DPAPI vetëm nuk e zgjidh këtë);
- adapterët realë të projekteve, raporteve, instalimeve, intervenimeve, prioriteteve, materialeve, GPON dhe financave;
- lidhja e radhës lokale me endpoint-et cloud server-side, testimi i ciklit real të sinkronizimit dhe zgjidhja e konflikteve në UI;
- rezultatet e CI për testet e aktivizimit/sintaksës, testet Windows 10/11, build i verifikuar dhe prova e rikthimit të backup-it.

Mos e përdor këtë prototip për punë reale dhe mos kopjo të dhëna Production në të.

## Komanda zhvillimi
Nga ky folder, në mjedis Windows me Node.js 20+:
- `npm install`
- `npm run lint`
- `npm start`
- `npm run dist:win`

Build-i duhet të kalojë testet e SQLCipher/native modules para se të shpërndahet.

## Përparimi i fundit
- Import i paketës së aktivizimit me nënshkrim Ed25519 dhe kontroll të skadimit.
- Provisioning transaksional i llogarive lokale me hash Argon2id; nuk importohen fjalëkalime në tekst të hapur.
- Hyrja bllokohet pa aktivizim të vlefshëm.
- Teste `node --test` dhe workflow CI për kontroll sintakse/aktivizimi.
- Ky mekanizëm nuk është ende operacional për shpërndarje: mungon çelësi publik zyrtar dhe procesi server-side që lëshon paketa të nënshkruara.\n\n- Shtresa e të dhënave lokale tani refuzon qasjen e punëtorëve te çmimet, financat, pagat dhe llogaritë; fusha private filtrohen edhe brenda objekteve të futura.\n- Ngjarjet lokale ruhen në outbox me ID unike; moduli i radhës mbështet marrjen, konfirmimin, retry dhe shënimin e konflikteve. Nuk ka ende lidhje aktive me serverin cloud.\n