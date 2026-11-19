# Autoriteti i aktivizimit EVO Portable

Ky mjet krijon çelësat Ed25519 dhe paketa të nënshkruara për aktivizimin offline.

## 1. Krijo çiftin e çelësave (vetëm një herë)

Në një PC administrativ të sigurt, brenda folderit `portable`:

```powershell
npm install
node scripts/evo-activation.js keygen C:\EVO-Secure\activation-private.pem .\activation-public.pem
```

- `activation-private.pem` është sekret kritik. Mbaje jashtë repository-t, jashtë USB-së së punëtorëve dhe me kopje rezervë të sigurt.
- `activation-public.pem` nuk është sekret; kyçet në paketën e aplikacionit pas kontrollit nga administratori.
- Mos e gjenero përsëri çiftin pasi të jetë shpërndarë aplikacioni: paketat e vjetra nuk do të verifikohen me çelës të ri.

## 2. Përgatit përdoruesit

Krijo `users.json` në PC administrativ (mos e commit-o). Shembull:

```json
[
  {
    "login_name": "admin",
    "display_name": "Administratori",
    "role": "admin",
    "password": "FJALEKALIM_I_GJATE_12+"
  },
  {
    "login_name": "punetori1",
    "display_name": "Punëtori 1",
    "role": "worker",
    "password": "FJALEKALIM_I_GJATE_12+"
  }
]
```

Fjalëkalimet hash-ohen me Argon2id; nuk futen në paketë si tekst i hapur.

## 3. Lësho paketën për pajisjen

```powershell
node scripts/evo-activation.js issue C:\EVO-Secure\activation-private.pem .\users.json .\device-01.evoactivation DEVICE-01 ACTIVATION-01 2027-12-31T23:59:59.000Z
```

Importoje skedarin `.evoactivation` në EVO Portable. Çdo pajisje duhet të ketë `device_id` dhe `activation_id` të përshtatshëm.

## Status dhe kufizime

- Ky është mjet fillestar offline; nuk është panel administrimi dhe nuk sinkronizon llogaritë me EVO Online.
- Para build-it përfundimtar, kopjo çelësin publik të miratuar në `portable/activation-public.pem` dhe konfiguro Electron Builder ta vendosë në `resources/activation-public.pem`.
- Çelësi privat nuk duhet të jetë kurrë në GitHub, në paketën e punëtorit ose në kodin e aplikacionit.
- Mos përdor të dhëna reale të punëtorëve deri sa aktivizimi, shpërndarja e kredencialeve dhe rikthimi të testohen në Windows.


## GitHub Actions build configuration

Before running the Windows build workflow, add the approved PEM public key as the repository Actions secret `EVO_ACTIVATION_PUBLIC_KEY`. The workflow fails closed if this secret is missing or is not a PEM public key. It writes a temporary `activation-public.pem`, packages it into Electron `resources/activation-public.pem`, and removes the temporary source file even if the build fails. Never add the private key as a GitHub Actions secret for the worker build; the private key remains only on the secure activation-issuer PC.


## Lidhja me kompjuterin

Aplikacioni lexon Windows MachineGuid dhe e kthen në një identifikues EVO me hash SHA-256. ID-ja shfaqet në ekran para aktivizimit; përdore atë si `device-id` kur lëshon paketën. Importi refuzon paketat që kanë ID tjetër. Ndryshimi i Windows-it ose MachineGuid mund të kërkojë riaktivizim. Ky është kontroll i lidhjes me identitetin e instalimit të Windows-it, jo mbrojtje kundër administratorit që mund ta klonojë ose manipulojë sistemin operativ.
