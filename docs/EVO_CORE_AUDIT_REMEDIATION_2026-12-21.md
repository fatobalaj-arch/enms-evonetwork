# EVO CORE – remediation bundle (2026-12-21)

## Scope and invariants

This branch groups the first safe remediation set for the full EVO CORE audit. Production is not changed by this branch. The worker login, roles, permissions, page allowlists, project visibility, daily report form, and all existing worker flows are explicitly out of scope and must remain unchanged.

No production database data is deleted or rewritten by this bundle.

## Implemented in this bundle

- Monthly Supabase backup workflow now requires the GitHub Actions secret `BACKUP_ENCRYPTION_PASSPHRASE`.
- Backup archives are encrypted with GPG symmetric AES-256 before upload or email.
- GPG reads the passphrase from a protected temporary file, not a process argument.
- The encrypted archive is decrypted and its tar contents are checked before the plaintext archive is securely removed.
- Only the encrypted archive and its checksum are uploaded; email attaches the encrypted archive or links to the artifact if too large.
- A regression test is included in `npm test` to prevent accidental plaintext backup publication.

## Required repository configuration before enabling the workflow

Create a strong, unique `BACKUP_ENCRYPTION_PASSPHRASE` Actions secret in the GitHub repository. Store the recovery passphrase separately in an approved password manager / offline recovery location. Do not send it in email or commit it to the repository. The workflow intentionally fails closed until this secret exists.

## Remaining audit findings – do not auto-repair

1. Four approved work-report rows and four construction-book rows lack `contract_item_id`. Match each row to the official contract position using the original report, description, unit, quantity and approved price. Do not guess a mapping or modify approved financial values.
2. Reconcile the applied Supabase migration history with repository migration files. The live history has legacy/unmatched entries; do not re-run historical migrations or rewrite migration history until a reviewed reconciliation plan exists.
3. Supabase Auth leaked-password protection is disabled. Enable it in the Auth security settings after reviewing the user impact and supported password policy.
4. The four SECURITY DEFINER RPC warnings are not equivalent risks: installation claim and absence RPCs are intentionally callable by authenticated sessions and enforce worker/admin identity in their function bodies. Keep their role checks and regression tests; do not revoke authenticated EXECUTE without replacing the frontend RPC path.
5. Review the five foreign-key indexes and 78 unused-index notices against query plans and production traffic before changing indexes.
6. Finance snapshots and payments require business-approved source data before populating values; zero rows/values are not proof of a broken module.
7. Visually test all administrator and worker screens on mobile and desktop with real sessions. Automated static tests do not replace the director's acceptance tests.
8. Review branch/PR hygiene and repository branch protection separately. Do not delete branches or PRs based only on age.

## Acceptance gate

- CI and all repository regression tests pass.
- Backup encryption test passes and a manual workflow run succeeds after the secret is configured.
- No worker access or workflow regression.
- Financial orphan rows are mapped only from authoritative source documents.
- Supabase migration reconciliation is reviewed before any production SQL change.
- Preview deployment is verified before the single production merge/deployment.
