# EVO / ENMS — struktura dhe arkitektura

Ky dokument përshkruan strukturën e depos sipas versionit të kontrolluar për pastrim. Rrugët e API-së janë kontrata publike të përdorura nga klienti dhe nuk duhen riemërtuar pa migrim të koordinuar.

## Struktura reale

```text
/
├── index.html                 # Ndërfaqja web dhe hyrja e aplikacionit
├── assets/app.js              # Logjika kryesore e klientit
├── public-sw.js               # Service worker dhe cache i PWA
├── manifest.json              # PWA manifest
├── vercel.json                # Routing, headers dhe cron
├── package.json               # Runtime dependencies dhe Node engine
├── evo-icon-v2.svg            # Ikona e aplikacionit
├── api/
│   ├── workers/manage.js      # Menaxhimi i punëtorëve dhe verifikimi i sesionit
│   ├── installations.js       # Porositë dhe cikli i instalimeve
│   ├── priority-tasks.js      # Detyrat prioritare
│   ├── director-notices.js    # Njoftimet e drejtorit
│   ├── reports.js             # Raportet ditore
│   ├── gpon/reports.js        # Raportet GPON
│   ├── intervention-expenses.js
│   └── push/                  # Abonimet dhe rikujtimet
├── supabase/
│   ├── migrations/            # Migrimet e versionuara
│   ├── baselines/             # Gjendje reference të skemës
│   └── functions/             # Edge Functions
├── scripts/                   # Kontrollet lokale dhe CI
├── tests/                     # Testet e regresionit
├── .github/workflows/         # CI dhe backup
├── RECOVERY/                  # Udhëzime dhe gjendje rikuperimi
└── docs/                      # Arkitektura dhe procedurat
```

## Rregulla që nuk negociohen

- Mos i zhvendos ose riemërto skedarët `api/**` pa përditësuar thirrjet e klientit, konfigurimin Vercel dhe testet.
- Çdo ndryshim i databazës bëhet me migrim të ri timestamp në `supabase/migrations`. Migrimet e aplikuara dhe baseline-et nuk fshihen ose rishkruhen gjatë pastrimit.
- Historiku i instalimeve, raportet, të dhënat financiare dhe të dhënat e punëtorëve janë të dhëna operative; nuk janë skedarë të tepërt.
- UI dhe logjika kryesore janë aktualisht të përqendruara në `index.html` dhe `assets/app.js`. Ndarja në module duhet bërë gradualisht, me testim të çdo rrjedhe pas çdo hapi.
- Mos ruaj sekrete, tokenë, dump-e databaze apo skedarë `.env` në Git.
- Mos krijo versione të reja Production për testim. Përdor degë pune dhe preview; Production ndryshohet vetëm pas kalimit të kontrolleve dhe miratimit.

## Rrjedha e të dhënave

Browser → Vercel API → verifikim Supabase Auth → verifikim profili/roli → Supabase DB.

Funksionet që përdorin service-role duhet ta verifikojnë tokenin dhe rolin në server. Çelësi service-role nuk dërgohet kurrë te browser-i.

## Kufijtë e aksesit

- Punëtori sheh dhe ndryshon vetëm të dhënat që i lejojnë endpoint-et për rolin worker.
- Veprimet administrative verifikojnë rolin admin në server dhe në funksionet SQL.
- Historiku i instalimeve ruhet në tabelat përkatëse të eventeve; korrigjimet nuk duhet ta fshijnë historikun.

## Procesi i pastrimit

1. Krijohet një pikë rikthimi nga commit-i i saktë që përdoret nga Production.
2. Ndryshimet bëhen në degë të veçantë, jo drejtpërdrejt në Production.
3. Çdo ndryshim duhet të ketë test ose arsyetim të dokumentuar.
4. Kalojnë kontrollet e sintaksës, konfigurimit dhe regresionit.
5. Kontrollohen veçmas hyrja, paneli i punëtorit, instalimet, raportet, GPON, financat dhe njoftimet.
6. Vetëm pas verifikimit krijohet PR për integrim. Asnjë të dhënë operative nuk fshihet si pjesë e pastrimit të kodit.
