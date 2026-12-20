# EVO CORE — Inventari i moduleve dhe adapterëve

Bazuar në kodin e degës `main` (baseline `126a58a9aa6f70df5a561bcc11f01cdf54f3a1e9`). Ky dokument është inventar teknik, jo pretendim se të gjitha modulet janë integruar plotësisht.

## Gjendja e shtresave ekzistuese

| Moduli / burimi | Implementimi ekzistues | Gjendja për EVO CORE |
|---|---|---|
| Autorizimi i drejtorit | `lib/evo-owner-auth.cjs`, `api/evo-core.js` | Kontroll server-side; duhet ripërdorur nga çdo adapter |
| Shëndeti i sistemit | `lib/evo-core.cjs`, `api/evo-core.js` | Audit read-only ekziston; zgjerim me rezultate të strukturuara |
| Konfigurimi i menusë | `api/admin-config.js`, `lib/evo-admin-config.cjs` | Write i kufizuar, revision + histori; nuk është CRUD biznesi |
| Inteligjenca e raporteve | `lib/evo-intelligence.cjs`, `assets/evo-report-intelligence.js`, `api/reports.js` | Normalizim, përputhje konservative dhe review; jo motor universal komandash |
| Raportet GPON | `api/gpon/reports.js` | Adapter read-only dhe komandat e shkrimit duhen specifikuar veçmas |
| Instalimet | `api/installations.js` | Cikël ekzistues claim/status/history; CORE duhet të lexojë dhe të thërrasë vetëm kontrata të miratuara |
| Intervenimet / detyrat prioritare | `api/priority-tasks.js`, `api/intervention-expenses.js` | Burime të ndara; duhet model i përbashkët analitik pa bashkuar të dhënat |
| Punëtorët | `api/workers/manage.js` | Të dhënat sensitive; vetëm kontrolle diagnostike për drejtorin, asnjë ndryshim kredencialesh automatik |
| Financat / kontratat / pagat | tabelat e përdorura nga `api/evo-core.js` dhe `api/reports.js` | Zonë kritike; read-only reconciliation së pari, çdo shkrim me aprovim të dyfishtë |
| Mbyllja e projektit | `supabase/functions/evo-project-closeout-worker/index.ts` | Worker ekzistues; kërkon kontratë të qartë për dry-run, ekzekutim dhe verifikim |
| Backup / rikuperimi | `.github/workflows/evo-monthly-backup.yml`, `RECOVERY/` | Workflow ekziston; duhet provë reale e restore para se të quhet i verifikuar |

## Kontrata standarde për adapter

Çdo adapter i ri duhet të implementojë:
1. `describe()`: emri, versioni, aftësitë dhe burimi autoritativ.
2. `authorize(actor, action)`: verifikim server-side i identitetit, rolit dhe pronësisë.
3. `read(query)`: lexim me filtra, kufi dhe pagination.
4. `plan(command)`: validim i parametrave dhe plan pa efekte anësore.
5. `execute(plan, approval)`: vetëm veprime allowlist, revision precondition dhe idempotency key.
6. `verify(receipt)`: rilexim nga burimi autoritativ.
7. `rollback(receipt)`: vetëm kur veprimi është i kthyeshëm dhe rollback është provuar.

Asnjë adapter nuk lejohet të pranojë SQL, emra tabelash ose emra funksionesh arbitrare nga teksti i përdoruesit.

## Prioriteti i zbatimit

1. **Command Gateway read-only** — qëllimi, entiteti, filtrat, periudha dhe përgjigjja nga burimi i vërtetë; pyetje të paqarta kërkojnë sqarim.
2. **Read adapters** — projekte, punëtorë, raporte, instalime, intervenime, kontrata, katalog, financa dhe paga.
3. **Reconciliation** — raporte kundrejt kontratave, sasi kundrejt raporteve të aprovuara, lidhje projektesh, dublikime me ID burimore.
4. **Plan/approval/execute** — vetëm për operacione me kontratë të përcaktuar dhe test rollback.
5. **Dashboard dhe alarme** — vetëm me intervale të kufizuara që nuk rrisin faturimin.

## Kufizime të ruajtura
- Nuk shtohet AI API, abonim, shërbim apo infrastrukturë me pagesë.
- Nuk krijohet degë testuese Supabase dhe nuk bëhen shkrime në databazën Production.
- Nuk ndryshohen login, role, RLS, dukshmëria e projekteve, çmimet, kontratat, raportet e aprovuara apo pagat.
- Nuk rikthehet planifikimi ditor i ekipeve ose automjeteve.
- Nuk ndryshohet rrjedha ekzistuese e raportimit ditor.
- PR #254 mbetet draft; Production nuk preket.

## Kriteri për të kaluar në implementim
Për secilin domain duhet të dokumentohen endpoint-i burimor, metoda HTTP, kontrollet e autorizimit, fushat e lexueshme/shkrueshme, invariants, idempotency, event/audit, testet dhe mënyra e rikthimit. Nëse mungon njëra, adapteri mbetet read-only.
