# EVO Global Intelligence Engine

## Purpose
One shared, conservative analysis layer for all EVO modules. It must understand spelling variation, Albanian diacritics, abbreviations, units, and catalogue terminology without guessing contractual meaning.

## Safety contract
- Exact normalized code, name, or explicitly approved alias may be matched automatically.
- Fuzzy similarity is suggestion-only and always requires director review.
- Unit mismatch, multiple exact matches, missing catalogue data, and missing project contract are blocking review states.
- Never create contract positions or prices from free text.
- Never rewrite approved/historical records or price snapshots.
- Duplicate prevention must use stable source IDs/idempotency keys, not text similarity alone.
- No financial posting from pending or rejected records.

## Shared implementation
- `lib/evo-intelligence.cjs`: canonical text normalization, unit normalization, conservative catalogue matching, and duplicate-line analysis.
- `api/reports.js`: daily report unit validation now uses the shared unit normalizer; existing project-contract mapping and duplicate-submission protections remain authoritative.
- `tests/evo-intelligence.test.cjs`: focused regression cases.
- `scripts/check-regressions.cjs`: release guard assertions for shared-engine use and safe fuzzy-match behavior.

## Required module integrations before production
1. Daily worker reports and their plain-text description paths.
2. GPON expansion reports and material implementation records.
3. Residential installations and indoor cable positions.
4. Project work positions and project closeout.
5. Interventions and priority-task expense reports.
6. Contract catalogue mappings and finance/billing ledger.
7. Director dashboards, exports, and reconciliation.

Each integration must resolve against the current project's own contract, preserve units, enforce approval state, and write through the existing source record/ledger exactly once.

## Release gates
- Run the complete regression suite and JavaScript/TypeScript checks.
- Test exact aliases, misspellings, ambiguous descriptions, unit mismatch, duplicate submissions, contract changes, reopening/reapproval, and historical snapshots.
- Reconcile project and director totals across every source module.
- Verify RLS and worker/admin boundaries.
- Deploy only after all gates pass. Until then this branch is not production and no production data is modified.
