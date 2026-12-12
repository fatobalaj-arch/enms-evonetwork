# EVO operations and recovery guide

## Production safety
- Keep production deployments tied to reviewed commits. Do not merge stale branches just to clear the pull-request list.
- Review every changed file and its effect on existing director and worker workflows before release.
- Never place Supabase service-role keys, database passwords, VAPID private keys, cron secrets, or email app passwords in source code, browser code, screenshots, or logs.
- Variables exposed to browser code (including `VITE_*`) must never contain privileged secrets.
- Do not apply production database migrations until the repository migration history has been reconciled with the live Supabase migration history and a rollback plan is reviewed.

## Automated quality gate
The workflow `.github/workflows/evo-quality-gate.yml` checks:
- JSON syntax for `package.json`, `manifest.json`, and `vercel.json`;
- JavaScript syntax for API handlers, inline JavaScript in `index.html`, and `public-sw.js`;
- patch whitespace.

These are static checks. They do not replace phone/browser regression tests, worker-account tests, or end-to-end checks against a separate test database.

## Backup and recovery
The monthly workflow now exports PostgreSQL roles/schema/data, Supabase Auth user records (including user/app metadata and identities), Storage bucket configuration, and downloaded Storage objects. It creates SHA-256 checksums, packages the export, stores a GitHub Actions artifact for 90 days, and emails the archive when it is no larger than 17 MB (otherwise the email points to the Actions run). Auth password hashes are not exported, so restored users may need password resets. This is broader backup coverage, but it is not yet a proven disaster-recovery process: a restore rehearsal in a separate Supabase project remains mandatory.

Recovery checklist:
1. Pause production changes while investigating an incident.
2. Preserve the last known-good deployment ID, Git commit, logs, and timestamps.
3. Confirm the backup artifact and checksum are available.
4. Restore into a separate recovery project first; never experiment over the live database.
5. Verify schema, users, files, worker logins, installation orders, work reports, and push notifications.
6. Plan production recovery only after the separate recovery project passes verification.

## Before every production release
- Review the exact commit and changed files.
- Confirm the quality-gate workflow passes.
- Confirm no unintended database migration is being applied.
- Check director and worker journeys on phones, including installation claims, interventions, priority tasks, daily reports, and navigation.
- Confirm the PWA receives the new version and does not remain on stale cached assets.
- Keep the previous production deployment available for rollback.

## Known production follow-ups
- Reconcile Git migration files with the migration history recorded in the live Supabase project before any schema deployment.
- Run and verify the scheduled/manual backup, then rehearse restoration of PostgreSQL, Auth user metadata, and Storage objects in a separate project. Record counts, checksums, login recovery, and object access; do not call disaster recovery complete until this passes.
- Review Supabase security-advisor findings without adding broad client grants or weakening existing in-function admin checks.
- Use a separate test Supabase project for preview deployments; do not use production data for experimental previews.


## Përditësim i kontrolleve – 20.11.2026

Quality gate `.github/workflows/evo-quality-gate.yml` tani përfshin:
- kontrollet JSON dhe sintaksën e API-së, browser bundle-it dhe service worker;
- `node scripts/check-regressions.cjs`, që kontrollon ndarjen e raporteve ditore/intervenimeve, tarifën e kombinuar 39,50 €, panelin e intervenimeve për punëtorin, ridrejtimin e financave, privatësinë e eventeve të vjetra dhe autorizimin API (JWT, profil aktiv, role admin/worker, pronësinë e intervenimit dhe RPC atomike).

Për commit-in `df6c55474d9440c2530f0f4f681351d93317df56`, të dy workflow-t (EVO dhe ENMS) përfunduan me SUCCESS dhe Vercel Production arriti READY.

**Kufizim:** dega `main` është aktualisht `protected=false`; workflow-t ekzekutohen, por nuk janë ende status checks të detyrueshme që bllokojnë merge/publish. Duhet që pronari ta aktivizojë branch protection dhe t'i kërkojë kontrollet `EVO quality gate` dhe `ENMS quality gates`.

Testimi real në telefon me llogari admin dhe worker mbetet i hapur. Nuk duhet të shënohet si E2E i përfunduar.

## Backup/restore audit – 2026-12-12

See [`RECOVERY/BACKUP-RESTORE-READINESS-2026-12-12.md`](../RECOVERY/BACKUP-RESTORE-READINESS-2026-12-12.md) for the current repository-side audit. It records the 99 migration files found on `main`, the duplicate migration version requiring reconciliation, and the backup/restore limitations. The 2026-11-13 database manifest is historical only; do not use it as current production state. No live migration or restore has been performed.
