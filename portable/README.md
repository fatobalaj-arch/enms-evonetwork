# EVO Portable — zhvillim

Ky aplikacion është klient desktop Windows i ndarë nga EVO Online. Çdo ndryshim mbetet në degën `feature/evo-portable-offline`; nuk prek Vercel Production ose databazën Supabase.

## Statusi real

**Prototip teknik — jo për punë operative.** Ka hyrje lokale Argon2id, databazë SQLCipher, autorizime sipas rolit, audit log dhe radhë lokale outbox. Nuk është ende versioni i plotë EVO.

### Të implementuara në kod
- Izolim Electron: context isolation, sandbox, node integration off, CSP pa rrjet nga renderer.
- Databazë SQLCipher dhe çelës i mbështjellë me Argon2id + AES-256-GCM.
- Aktivizim lokal me nënshkrim Ed25519; mjet fillestar lëshimi te `scripts/evo-activation.js`.
- Llogari lokale me hash Argon2id.
- Ndarje e financave nga roli worker dhe kufizime për operacionet lokale.
- Outbox me UUID idempotence, retry, rikuperim pas ndërprerjes dhe ruajtje konfliktesh.

### Ende mungojnë — bllokojnë përdorimin real
1. **Ndërfaqja e moduleve:** pas hyrjes nuk ka panele pune për projektet, raportet ditore, pozicionet, instalimet, intervenimet, prioritetet, materialet dhe GPON.
2. **Sinkronizimi cloud:** mungon adapter/API server-side i lidhur me EVO Online, autentikimi cloud, pull/push dhe zgjidhja e konflikteve në UI.
3. **Aktivizimi zyrtar:** mjeti i lëshimit ekziston, por çelësi privat duhet ruajtur jashtë GitHub-it; çelësi publik zyrtar ende nuk është futur në build.
4. **Backup/rikthim:** IPC refuzon backup-in derisa të implementohet arkivi i enkriptuar dhe të provohet rikthimi.
5. **USB/Windows:** kërkohet test në Windows 10/11 dhe në dy PC. Duhet verifikuar shkrimi në USB me leje të kufizuara.
6. **Nënshkrimi i instaluesit:** CI raporton se mungon certifikata code-signing; Windows mund të shfaqë paralajmërime SmartScreen.
7. **Testet reale:** kalimi i build-it nuk provon funksionimin në kompjuterin e përdoruesit.

## Siguria dhe të dhënat
- Mos fut çelësa Supabase/service-role, kredenciale reale apo të dhëna Production në klientin offline.
- Punëtori nuk duhet të marrë çmime, paga, kontrata apo sekrete.
- Marrja e instalimit nga pajisja offline mbetet `pending` deri në konfirmimin unik nga serveri.
- Mos fshi historikun; përdor tombstone dhe audit log.
- Backup-i nuk quhet i vlefshëm pa provë rikthimi.

## Komandat
Nga folderi `portable` në Windows:
```powershell
npm ci
npm run lint
npm test
npm run dist:win
```

Shih `docs/ACTIVATION-ISSUER.md` për aktivizimin offline. Çelësi privat duhet të ruhet jashtë repository-t.

## Rregulli i publikimit
Asnjë build i kësaj dege nuk është version operativ. Publikimi për punëtorë lejohet vetëm pas plotësimit të moduleve, sinkronizimit, backup/rikthimit, testimit Windows/USB dhe auditimit të sigurisë. Main/Production mbetet i paprekur.
