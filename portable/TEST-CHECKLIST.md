# EVO Portable — checklist i testimit

## Para prototipit
- [ ] Inventar i të gjitha tabelave, views, RPC-ve, API-ve dhe Storage buckets.
- [ ] Inventar i të gjitha veprimeve UI dhe roleve.
- [ ] Hartëzim i ID-ve ekzistuese me UUID lokal pa ndryshuar ID-të cloud.
- [ ] Projekt testues i ndarë nga Production.

## DB lokale dhe siguria
- [ ] SQLCipher/enkriptim i verifikuar në pushim.
- [ ] DPAPI/safeStorage dhe rikuperim i çelësit i testuar.
- [ ] Argon2id, rate limiting dhe lockout.
- [ ] Role admin/worker të testuara; çmimet nuk ekspozohen për worker.
- [ ] Audit log append-only.

## Offline
- [ ] Krijim/ndryshim/ruajtje për çdo modul të aprovuar pa internet.
- [ ] Mbyllje e programit dhe rinisje pa humbje.
- [ ] Humbje e papritur e energjisë pa korruptim DB.
- [ ] Heqje e sigurt e USB-së dhe rikuperim pas ndërprerjes.

## Sinkronizim
- [ ] Idempotency për çdo event.
- [ ] Retry me backoff dhe resume pas ndërprerjes.
- [ ] Pa dublikatë pas sinkronizimit të përsëritur.
- [ ] Konfliktet paraqiten qartë; histori nuk mbishkruhet.
- [ ] Claim i instalimit offline mbetet pending deri në konfirmim serveri.
- [ ] Test me dy PC që punojnë offline në të njëjtat të dhëna.

## Paketim dhe rikuperim
- [ ] Windows 10 dhe Windows 11.
- [ ] USB portable pa Node.js të instaluar.
- [ ] Installer i nënshkruar dhe çinstalim i pastër.
- [ ] Backup i enkriptuar, checksum dhe restore rehearsal.
- [ ] Update i aplikacionit pa prekur databazën lokale.
- [ ] Pilot i ndarë; asnjë test shkatërrues në Production.
