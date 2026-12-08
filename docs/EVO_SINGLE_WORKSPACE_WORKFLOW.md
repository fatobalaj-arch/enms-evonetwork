# EVO — canonical trunk and controlled work branch

**Production trunk:** `main`.  
**Current audit workspace:** `evo-master-audit-20261208`, created from the exact Production baseline inspected on 2026-12-08.  
**Historical workbench:** `evo-closeout-workbench`, preserved but frozen for this audit because it is heavily divergent from current `main`.

## One active workspace rule

- Only `main` is the Production source of truth.
- Only `evo-master-audit-20261208` is the active workspace for this audit cycle.
- Do not start parallel feature branches or create replacement production projects/domains.
- Do not delete or force-reset the historical workbench branch. Its changes must be reviewed individually before any cherry-pick.
- Once this audit branch is reviewed and explicitly approved for integration, close the cycle and return to one canonical active workspace based on the resulting `main`.

## Cycle for every change

1. Inspect the exact current `main` baseline and relevant files/database state.
2. Make one focused, reversible change on the active audit workspace.
3. Record the reason, evidence, affected modules, and rollback path in the audit register.
4. Review the actual diff and migration implications. Do not run the director's acceptance tests on their behalf.
5. Keep Production untouched until the director explicitly approves a release.
6. Before release, reconcile migrations, review the complete diff, and confirm the intended PR/check process.
7. After an approved release, verify the official Production deployment and the changed feature; never create a competing live version.

## Guardrails

- Never push unfinished work directly to `main`.
- Never merge a divergent historical branch wholesale.
- Never apply SQL to Production merely because a migration file exists in Git.
- Never alter contract rates, payroll, approved quantities, source reports or historical financial snapshots as incidental cleanup.
- Never delete indexes, policies, tables or branches based only on automated warnings.
- Do not claim a feature or release is verified without evidence.
- The director performs final application acceptance testing.

The audit branch is a work area only; it does not change Vercel Production or Supabase Production.
