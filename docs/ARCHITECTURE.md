# ENMS – struktura dhe arkitektura

Ky dokument përshkruan strukturën reale të depos. Rrugët e API-së janë të organizuara sipas funksionit dhe duhet të ruhen të qëndrueshme sepse emrat e tyre janë URL publike të përdorura nga aplikacioni.

## Struktura

```text
/
├── index.html                 # Aplikacioni web (UI dhe logjika e klientit)
├── manifest.json              # PWA manifest
├── public-sw.js               # Service worker; nuk cache-on /api/*
├── vercel.json                # Headers, cron dhe konfigurimi i funksioneve
├── package.json               # Runtime dependencies dhe skriptet
├── evo-icon*.svg              # Ikonat e aplikacionit
├── api/
│   ├── workers/               # Hyrja dhe menaxhimi i llogarive
│   ├── installations.js       # Porositë, publikimi, pretendimi dhe historiku
│   ├── priority-tasks.js      # Detyrat prioritare
│   ├── director-notices.js    # Njoftimet e drejtorit
│   ├── reports/               # Opsionet dhe dorëzimi i raporteve
│   ├── push/                  # Abonimi dhe rikujtimet push
│   └── google-drive/          # OAuth start/callback
├── supabase/migrations/       # Ndryshimet e versionuara të databazës
├── scripts/                   # Kontrollet automatike lokale/CI
├── .github/workflows/         # CI dhe backup mujor
└── docs/                      # Dokumentimi teknik dhe procedurat
```

## Rregullat e organizimit

- Mos i zhvendos skedarët `api/**` pa përditësuar URL-të e thirrura nga klienti dhe testet; Vercel i ekspozon sipas rrugës së skedarit.
- Çdo funksion i ri server-side vendoset në nënfolderin përkatës: `api/workers`, `api/reports`, `api/push`, `api/google-drive`, ose një modul i ri me emër të qartë.
- Çdo ndryshim i skemës së databazës bëhet si migrim i ri me timestamp në `supabase/migrations`. Mos i ndrysho migrimet e aplikuara.
- UI mbetet në `index.html` për momentin. Ai është skedar i madh monolitik; ndarja e tij në module është punë e veçantë dhe duhet bërë gradualisht, me testim të hyrjes, panelit të punëtorit, instalimeve, raporteve dhe GIS.
- Mos ruaj sekrete, tokenë, dump-e databaze apo skedarë `.env` në Git.

## Rrjedha e të dhënave

Browser → Vercel API → verifikim Supabase Auth → verifikim profili/roli → Supabase DB.
Funksionet që përdorin service-role duhet ta verifikojnë vetë tokenin e përdoruesit dhe rolin në server. Çelësi service-role nuk dërgohet kurrë te browser-i.

## Kufijtë e aksesit

- Punëtori sheh dhe ndryshon vetëm të dhënat që i lejojnë endpoint-et për rolin worker.
- Veprimet administrative verifikojnë rolin admin në server dhe në funksionet SQL.
- Historiku i instalimeve ruhet në tabelën e eventeve; korrigjimet nuk duhet të fshijnë historikun.
- Harta GPON është mjet dytësor; hyrja e punëtorit mbetet paneli kryesor.
