# EVO — Qendra e Administrimit dhe Rikuperimit

Status: specifikim i miratuar për implementim gradual.
Qëllimi: administrimi i përditshëm të bëhet nga paneli i drejtorit në EVO, pa pasur nevojë të përdoren platformat teknike për ndryshime administrative.

## Parimet e panegociueshme

1. Ruhet një instancë e vetme prodhimi dhe një degë kryesore e burimit.
2. GPS/geolocation mbetet jashtë sistemit.
3. Çdo veprim administrativ verifikohet në server; fshehja e një butoni në UI nuk është kontroll sigurie.
4. Konfigurimet ruhen si të dhëna të versionuara, jo si kod arbitrar i ekzekutueshëm.
5. Ndryshimet e skemës bëhen vetëm me migrime të reja, të rishikuara dhe me plan rikthimi.
6. Asnjë funksion nuk fshin ose mbishkruan raportet, instalimet, financat, pagat apo historikun.
7. Para aktivizimit të ndryshimeve kritike krijohet snapshot; rikthimi provohet në ambient të izoluar.
8. Publikimi kërkon testet automatike dhe kontrollin e rrjedhave admin/punëtor.

## Qendra e Administrimit

Paneli i vetëm i drejtorit duhet të menaxhojë:
- Punëtorët, llogaritë, rolet dhe statuset.
- Projektet, instalimet, klientët, raportet dhe intervenimet.
- Kontratat, pozicionet, çmimet dhe lidhjen e projekteve me kontratën.
- Rubrikat, nënrubrikat, menutë, formularët dhe fushat e personalizuara.
- Njoftimet dhe automatizimet.
- Pamjen, temat dhe renditjen e moduleve.
- Historikun e ndryshimeve, backup-et dhe rikthimin.

## Modeli i konfigurimit

Rubrikat dhe formularët e personalizueshëm ruhen në metadata të kontrolluara:
- module: identifikues i qëndrueshëm, emër, status, renditje;
- fields: identifikues, etiketë, tip i lejuar, kërkesë/opsional, renditje;
- permissions: role dhe veprime të lejuara;
- schema_version: versioni i strukturës;
- change_log: autori, koha, arsyeja dhe snapshot para/pas.

Tipet e fushave lejohen vetëm nga lista e sigurt (tekst, numër, datë, zgjedhje, checkbox). Nuk lejohet ekzekutim JavaScript-i ose HTML-je të futur nga administratori.

## Versionim dhe rikthim

Duhet të dallohen dy shtresa:
1. Versionet e konfigurimit/aplikacionit — rubrika, formularë, rregulla dhe cilësime.
2. Snapshot-et e të dhënave — databaza, Auth metadata dhe skedarët Storage.

Rikthimi i konfigurimit nuk duhet të rikthejë ose fshijë automatikisht të dhënat operative të krijuara më vonë. Rikthimi i databazës bëhet fillimisht në projekt të izoluar; kalimi në prodhim kërkon miratim të veçantë.

Çdo ndryshim kritik ndjek rrjedhën:
draft → validim → snapshot → konfirmim i drejtorit → aplikim → verifikim → regjistrim në historik.
Në dështim, sistemi e lë konfigurimin aktiv të paprekur dhe ofron rikthimin e snapshot-it të fundit të vlefshëm.

## Backup dhe rikuperim

Backup-i duhet të përfshijë:
- PostgreSQL roles, schema dhe data;
- Auth user metadata/identities dhe procedurë të dokumentuar për reset të fjalëkalimeve;
- Storage bucket configuration dhe objektet;
- manifest, timestamp, versionin e aplikacionit dhe SHA-256 checksums;
- inventarin e konfigurimeve të projektit dhe udhëzimet për secrets (sekretet nuk futen në arkiv të zakonshëm).

Kopjet duhet të kenë së paku dy destinacione të pavarura. Telefoni mund të jetë një kopje shtesë e enkriptuar, jo kopja e vetme. Ruajtja e backup-it në telefon kërkon aplikacion/kanal të sigurt dhe kontroll të integritetit.

Një backup nuk quhet i verifikuar derisa të rikthehet me sukses në ambient të veçantë dhe të provohen hyrja admin/punëtor, projektet, instalimet, raportet, financat dhe dokumentet.

## Fazat e implementimit

### Faza 0 — Siguria dhe baza (në zhvillim)
- Inventar i gjendjes aktuale dhe i privilegjeve.
- Kontroll i historikut të migrimeve para çdo DDL.
- Verifikim i backup-it më të fundit dhe i artifact-it.
- Krijim i një specifikimi të vetëm për panelin dhe rikuperimin.

### Faza 1 — Qendra e Administrimit, vetëm kontrolle të sigurta
- Zgjerim i panelit ekzistues EVO CORE.
- Navigim i vetëm për të gjitha kontrollet.
- Diagnostikë e gjendjes, historik ndryshimesh dhe gjendje e backup-it.
- Asnjë veprim shkatërrues ose ndryshim skeme nga UI.

### Faza 2 — Konfigurimi pa programim
- Menaxhim i rubrikave, fushave, formularëve dhe menusë përmes metadata.
- Preview para aktivizimit.
- Versionim dhe kthim prapa për çdo konfigurim.

### Faza 3 — Backup dhe rikthim i provuar
- Destinacion i dytë i pavarur me retention të qartë.
- Kopje shtesë e enkriptuar në telefon.
- Restore rehearsal në projekt të veçantë, me raport verifikimi.
- Panel për të parë statusin, datën, checksum dhe rezultatin e rikthimit.

### Faza 4 — Administrim i plotë operacional
- Menaxhim i moduleve ekzistuese nga paneli.
- Veprime me konfirmim, audit log dhe kontroll të roleve.
- Testim regresioni i çdo rrjedhe të punëtorit dhe drejtorit para publikimit.

## Pengesa të njohura që duhen zgjidhur para migrimeve

- Historia live e migrimeve Supabase dhe skedarët SQL të depos nuk janë harmonizuar plotësisht; ka emra/versione që kërkojnë hartëzim.
- Backup-i mujor ekziston si workflow, por prania e një artifact-i nuk provon integritetin ose rikthimin.
- Fjalëkalimet e përdoruesve Auth nuk përfshihen në eksportin aktual; kërkohet proces reset-i.
- Ruajtja 90-ditore e GitHub Actions nuk është destinacion afatgjatë i mjaftueshëm.

## Kriteret e pranimit

- Drejtori mund të krijojë/ndryshojë një rubrikë dhe fushë pa kod.
- Ndryshimi shfaqet vetëm pasi kalon validimin dhe konfirmimin.
- Drejtori mund të rikthejë konfigurimin e mëparshëm pa prekur raportet e reja.
- Backup-i rikthehet me sukses në ambient të izoluar.
- Punëtori nuk mund të hyjë në funksionet administrative.
- Asnjë rrjedhë ekzistuese e hyrjes, instalimeve, raporteve, financave apo intervenimeve nuk prishet.
- Nuk ka publikim prodhimi pa Quality Gate të suksesshëm dhe kontroll real të hyrjes admin/punëtor.
