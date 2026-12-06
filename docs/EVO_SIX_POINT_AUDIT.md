# EVO — six-point completion audit

Audit date: 2026-12-06. Scope: production database read-only inspection and source-branch verification. No production database rows were changed by this audit.

## 1. Global intelligence
- Shared deterministic engine is present on `main` and is being extended on `feat/evo-six-point-completion`.
- Daily report validation already imports the shared unit normalizer.
- Intervention expense validation now also imports and reuses the shared unit normalizer on this feature branch.
- Exact approved aliases can match; fuzzy suggestions remain review-only.
- Remaining integration: GPON description/canonicalization, project positions, materials, installation data quality, and a director-facing review workflow. The engine is not yet globally integrated.

## 2. Contract catalog — live read-only checks
- Active contract: `TK-LOT4-FERIZAJ`.
- Official contract item count: **67**.
- Contract mappings: **67 rows**, 67 distinct catalog items, 67 distinct contract items.
- Unmapped official contract items: **0**.
- Duplicate catalog mappings: **0**.
- All six current projects have a non-null `contract_id` pointing to the active contract.
- Caution: 6 approved historical work-report lines have a null `contract_item_id`. Their descriptions are empty and the position labels are SC/UPC patch leads / 1X8 SC/UPC. Do not auto-assign them: exact contractual treatment is not established by the current data. They require director review and reconciliation before declaring all historical work linked.

## 3. Tests and release gates
- Added `npm test` scripts for the intelligence tests and regression guards.
- Added `npm run check:syntax` for core UI and API modules.
- Added GitHub Actions workflow `.github/workflows/evo-quality.yml`.
- Local Node 22 execution of the intelligence test file passed.
- GitHub Actions runs have not yet been returned for the latest workflow commit; CI is therefore not marked passed.
- Production runtime integration tests and non-production database workflow tests remain open.

## 4. Security and data integrity
- Live schema inspection found **0 public tables without RLS**.
- Supabase critical security issue query returned **0 critical findings**.
- Supabase warnings remain: leaked-password protection is disabled; 17 multiple-permissive-policy performance warnings remain across operational/finance tables. These are not reported as critical, but require review and cleanup without weakening access rules.
- Historical report lines, billing snapshots, and source records were not edited during this audit.

## 5. Production and deployment
- Git-linked Vercel project automatically created a production deployment after the earlier merge to `main`.
- Latest observed production deployment: `dpl_vkT5bWYGAoMyfSKd8PnypsKo7hza`, state **READY**, branch `main`, commit `e70086c86c9d840a94b9565a4bbcdfc66982970a`.
- This confirms Vercel build/deployment readiness, not a complete browser/runtime acceptance test.
- The current six-point feature branch is not the production branch.

## 6. Finance, closeout, and final exports
- Existing central billing ledger contains posted rows for GPON, historical PDF imports, installations, interventions, and ordinary work reports; installation reversals are retained as void rows.
- The project closeout state table has one row for each of the 6 projects.
- GPON finalization table currently has 0 rows; the 7 GPON reports observed are approved, so formal project finalization/closeout is not yet evidenced.
- Final A4/Excel exports, totals reconciliation, and worker-payroll separation must be verified end-to-end against actual project records before sign-off.

## Release decision
**Not ready for final sign-off.** Keep changes on the feature branch until:
1. The 6 historical unlinked report lines are reconciled with an explicit approved decision.
2. All module adapters and duplicate guards are integrated and tested.
3. GitHub Actions passes.
4. Security warnings are reviewed and the auth password-protection setting is enabled by an authorized project owner.
5. GPON/project closeout and A4/Excel exports pass reconciliation in a non-production environment.
6. Production browser and API smoke tests pass after a controlled release.
