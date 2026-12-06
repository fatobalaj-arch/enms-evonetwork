# EVO — six-point completion audit

Audit date: 2026-12-06. Scope: production database read-only inspection and source-branch verification. No production database rows were changed by this audit.

## 1. Global intelligence
- Shared deterministic engine is present on `main` and is being extended on `feat/evo-six-point-completion`.
- Daily report validation already imports the shared unit normalizer.
- Intervention expense validation now also imports and reuses the shared unit normalizer on this feature branch.
- Exact approved aliases can match; fuzzy suggestions remain review-only.
- GPON report entry validation, duplicate keys, summary grouping and export keys now also reuse shared text/unit normalization on this feature branch.
- Remaining integration: project-position reconciliation, material movement/reporting, installation import identity review, and a director-facing review workflow. The engine is not yet globally integrated.

## 2. Contract catalog — live read-only checks
- Active contract: `TK-LOT4-FERIZAJ`.
- Official contract item count: **67**.
- Contract mappings: **67 rows**, 67 distinct catalog items, 67 distinct contract items.
- Unmapped official contract items: **0**.
- Duplicate catalog mappings: **0**.
- All six current projects have a non-null `contract_id` pointing to the active contract.
- Caution: 6 approved historical work-report lines have a null `contract_item_id`. Their descriptions are empty and the position labels are SC/UPC patch leads / 1X8 SC/UPC. Do not auto-assign them: exact contractual treatment is not established by the current data. They require director review and reconciliation before declaring all historical work linked.
- 75 GPON report-item rows exist; 14 have no direct `contract_item_id`. Read-only detail inspection shows 13 are accessory evidence explicitly included in cable-laying item 32.0 (KAPSE FLAT, FUNDORE and anchor accessories) and must not be billed separately. One test-of-primary-splitters row has no contractual price and is explicitly described as non-billable evidence; the latest stored closeout snapshot still counts it as unmatched, so that snapshot needs a safe refresh and verification.

## 3. Tests and release gates
- Added `npm test` scripts for the intelligence tests and regression guards.
- Added `npm run check:syntax` for core UI and API modules, including the GPON API.
- Added GitHub Actions workflow `.github/workflows/evo-quality.yml`.
- Local Node 22 execution of the intelligence test file passed.
- GitHub Actions runs have not yet been returned for the latest workflow commit; CI is therefore not marked passed.
- Production runtime integration tests and non-production database workflow tests remain open.

## 4. Security and data integrity
- Live schema inspection found **0 public tables without RLS**.
- Supabase critical security issue query returned **0 critical findings**.
- Supabase warnings remain: leaked-password protection is disabled; 17 multiple-permissive-policy performance warnings remain across operational/finance tables. These are not reported as critical, but require review and cleanup without weakening access rules.
- Historical report lines, billing snapshots, and source records were not edited during this audit.
- Migration-history reconciliation: production records **214 migrations**. The repository baseline CSV captured **159** versions through 2026-11-20; all 159 remain present in production, with **55 newer migrations** applied after that snapshot. A fresh read-only export of all 214 versions is added on this branch as `supabase/baselines/production-44816361251/migration-history-live-20261206.csv`. The baseline schema/policy/function inventory itself is still the older snapshot and needs a fresh export/reconciliation before a clean-room restore can be certified.

## 5. Production and deployment
- Git-linked Vercel project automatically created a production deployment after the earlier merge to `main`.
- Latest observed production deployment: `dpl_vkT5bWYGAoMyfSKd8PnypsKo7hza`, state **READY**, branch `main`, commit `e70086c86c9d840a94b9565a4bbcdfc66982970a`.
- This confirms Vercel build/deployment readiness, not a complete browser/runtime acceptance test. The latest 50-minute production runtime error query returned no error/fatal logs.
- The current six-point feature branch is not the production branch.

## 6. Finance, closeout, and final exports
- Existing central billing ledger contains posted rows for GPON, historical PDF imports, installations, interventions, and ordinary work reports; installation reversals are retained as void rows.
- Read-only reconciliation found **0 duplicate posted ledger keys**, **0 null price/total snapshots**, and **0 arithmetic mismatches** across ledger statuses.
- The installation project has 14 completed installations, all 14 with two posted contract lines each (28 posted lines); 7 historical lines remain void after reopen/reversal handling.
- The project closeout state table has one row for each of the 6 projects: 4 `ready`, 2 `review_needed` (Intervenimet and Rahovica).
- Current active project plans contain 9 active positions without direct catalog/contract links: 4 are known included accessories (FUNDORE, KAPSE FLAT, ADSS/FLET anchor accessories) and are excluded from separate billing; 5 remain unresolved and need exact mapping or explicit non-billable approval: `KUTI` (Objektet banesore – Faza 3), `Patch Panel 72F`, `Pigtella`, `Testime`, and `Testim i splitterave primar` (Rahovica). No fuzzy or invented contract mapping is applied.
- The Intervenimet snapshot has one unpriced historical material evidence row (“Fundore – evidencë, pa pagesë”); Rahovica has one unmatched test-evidence row. Neither should receive an invented price.
- Feature-branch fix: explicit historical material rows labelled “pa pagesë” are now separated into operational evidence in both the closeout UI and server snapshot; they are excluded from billable material totals/Excel. The GPON test-evidence rule remains review-safe and no synthetic contract price is assigned. These fixes still need automated CI and a manual non-production closeout refresh/reconciliation.
- GPON finalization table currently has 0 rows; the 7 GPON reports observed are approved, so formal project finalization/closeout is not yet evidenced.
- The feature branch now adds a separate A4 landscape print view to project closeout; the existing official Excel export remains the financial closeout artifact. Browser print testing and totals reconciliation must still pass before sign-off.
- Worker payroll remains a separate finance section/table; end-to-end reconciliation of payroll against approved reports and month totals remains open.

## Release decision
**Not ready for final sign-off.** Keep changes on the feature branch until:
1. The 6 historical unlinked report lines are reconciled with an explicit approved decision.
2. The 9 active project-plan rows and the two closeout review findings are resolved using contract-confirmed mapping or explicit non-billable evidence rules.
3. All module adapters and duplicate guards are integrated and tested.
4. GitHub Actions passes.
5. Security warnings are reviewed and the auth password-protection setting is enabled by an authorized project owner.
6. GPON/project closeout and A4/Excel exports pass reconciliation in a non-production environment.
7. Production browser and API smoke tests pass after a controlled release.
