# EVO CORE — autonomous system intelligence

## Purpose
EVO CORE is the system-owned monitoring and decision layer. It must operate without ChatGPT and without a paid AI API. The first implementation is dependency-free Node.js and deterministic; it does not require an AI model to run its checks.

## Current implementation
- Read-only audit of critical source/API/Edge Function files.
- Checks required project scripts and JavaScript syntax.
- Produces a machine-readable health report.
- Builds a repair queue for failed checks.
- Daily GitHub Actions schedule and manual workflow trigger.
- Administrator-only EVO CORE panel in the application.
- Server-side read-only health checks for core operational tables and the active contract.
- Core unit tests.
- No automatic source-code edits, production database writes, financial changes, contract changes, or deployments.

## Safety contract
1. Never invent or silently alter contract mappings, rates, payroll, approved reports, or source records.
2. Exact deterministic rules may classify data; uncertain/fuzzy matches go to director review.
3. Every future repair must be idempotent, logged, scoped, and reversible.
4. Database changes require a migration, backup/rollback plan, RLS review, and non-production verification.
5. Production release requires passing CI and an explicit release gate.
6. The application must remain usable if any optional AI model is offline.

## Roadmap to full EVO autonomy
- Add read-only Supabase health adapters for schema, RLS, migration drift, orphan references, duplicate operational keys, and finance reconciliation.
- Add module adapters for projects, teams, worker reports, GPON, installations, interventions, materials, contract catalogue, payroll, and closeout.
- Add a durable audit/event log with severity, evidence, owner, and resolution history.
- Add safe self-healing only for explicitly allowlisted idempotent operations; all financial and production-data repairs remain approval-gated.
- Add local/open-weight AI as an optional analysis assistant, never as a dependency for core operation.
- Add an EVO admin health screen with findings, evidence, proposed repair, approval, and rollback state.

## Honest status
The current release includes an administrator-only read-only runtime health panel for core operational tables and the default contract. It is still a monitoring foundation, not a claim that every workflow is already monitored or that EVO can rewrite and improve its own code. User-facing application tests remain pending. Those integrations must be implemented and verified incrementally before describing the system as fully autonomous.

## EVO CORE administration increment — 2026-12-18
- The owner-only configuration endpoint exposes only navigation labels until each operational adapter is implemented and tested end to end.
- Navigation labels are loaded for the active admin session and retain revision history and rollback.
- The runtime audit also checks active-project contract links and active work-position catalogue integrity (unit and source-catalog linkage).
- These diagnostics are read-only. They do not update project status, project visibility, contract assignments, position rows, rates, reports, payroll, or financial records.
- Worker account limits, worker roles, worker page allowlist, worker login, project visibility rules, and RLS policies are explicitly out of scope and must remain unchanged.
- The current feature branch is not approved for Production until the exact head SHA passes CI and its Vercel Preview is smoke-tested.


## EVO CORE evidence panel increment — 2026-12-18
- Integrity findings now include the affected project or position name, record ID, and exact issue category.
- The director can expand the evidence directly in EVO CORE instead of seeing only an aggregate count.
- Evidence is read-only; the panel does not offer automatic repairs for missing contract links, units, or source-catalog mappings.
- This increment does not change worker restrictions, project visibility, contract values, reports, payroll, or RLS.


## EVO CORE director command increment — 2026-12-18
- Added a deterministic, allowlisted natural-language command for changing supported director navigation labels.
- The command must match the explicit form "Ndrysho emrin e [modulit] në [emri i ri]".
- EVO CORE displays a preview and requires a separate director confirmation before calling the existing owner-protected configuration API.
- The write uses the current revision and preserves server-side validation, immutable history, and rollback.
- Unsupported commands are rejected; no model-generated SQL or arbitrary actions are executed.
- This increment changes only director navigation labels. It does not modify worker accounts, roles, permissions, worker navigation, project visibility, RLS, business data, contracts, prices, reports, or payroll.


## Report-to-contract integrity check — 2026-12-18
- EVO CORE now checks report lines for a missing `contract_item_id`.
- The check is read-only and reports the total count plus up to 50 concrete line/report identifiers for review.
- A missing contract link is a warning requiring financial review; the audit does not assign a contract item or alter prices, quantities, approvals, or totals.
- If more than 50 lines need review, the panel explicitly indicates that the evidence list is truncated.
- Worker access, roles, limits, project visibility, and RLS remain unchanged.


## Financial report-line audit refinement — 2026-12-18
- The report-line audit now detects either a missing contract-item link or a missing unit-price snapshot.
- Evidence identifies the specific missing field(s) per report line.
- Current production data snapshot: 16 report lines inspected; 4 missing contract-item links; 0 missing unit prices. No production rows were modified.
- The diagnostic remains read-only and does not match, price, approve, or alter any report.


## Command preview correctness — 2026-12-18
- Before asking for confirmation, the command panel now reads the persisted configuration and displays the actual current label, not only the default label.
- The preview displays the current revision, then the existing API enforces revision conflict protection on save.
- The command remains limited to allowlisted director navigation labels; no worker access, operational records, contracts, prices, reports, payroll, or RLS are changed.


## Module navigation feedback — 2026-12-18
- Admin hub cards now explicitly report when a destination does not yet exist in the current director navigation, rather than silently doing nothing.
- Existing destinations continue to use the application's own navigation buttons.
- Added a regression assertion for this behavior.
- This is a UX correctness improvement only; it does not change worker access, page allowlists, roles, permissions, project visibility, RLS, or business data.


## Read-only operational registries — 2026-12-18
- Added authenticated, owner-only GET views for projects and work positions in `api/evo-core.js`.
- Project view includes linked contract status to support review; position view includes unit and source-catalog integrity flags.
- EVO CORE panel renders these registries using escaped text and explicit read-only labels.
- Limits: 200 projects and 500 positions per request; the panel does not expose contract prices.
- No writes, worker permissions, worker page allowlists, project visibility rules, RLS, contracts, prices, reports, or payroll are changed by these views.


## Installation lifecycle integrity audit — 2026-12-19
- EVO CORE now checks active installation records for claim/status mismatches, missing publication timestamps, and missing source-batch links.
- Soft-deleted historical records are excluded from active-work warnings.
- Findings include installation ID and customer label, capped at 50 visible examples with an explicit truncation flag.
- The check is read-only and never claims, releases, republishes, deletes, or changes an installation.
- Existing unique identity-key protection and installation event history remain untouched.


## EVO CORE command center v2 — 2026-12-20
- Replaced the single-purpose rename-only command entry with deterministic Albanian intent recognition for system diagnostics, project registry, work-position catalogue, change history, and navigation to existing director modules.
- Read-only intents dispatch only to existing authenticated, owner-protected GET views; they do not write operational data.
- Navigation uses the application's existing router and does not add or alter worker pages or permissions.
- Existing rename command remains previewed, revision-checked, owner-protected, and separately confirmed.
- Unsupported operational mutations are not guessed or executed. CRUD adapters for projects, positions, materials, interventions, contracts, reports, finance, and payroll remain separate implementation work and must be added one domain at a time with validation, audit history, authorization, and rollback.
- No Supabase migrations or production data writes are part of this increment. No Production deployment is authorized by this change.


## Worker active-project visibility increment — 2026-12-20
- By explicit director authorization, the existing worker page allowlist now includes the Projects page.
- Workers can see active projects only; the database `projects_read` policy continues to exclude inactive/archived projects for worker sessions.
- The worker project cards show project name, location and status only; they do not display contract prices or financial totals.
- Project positions remain restricted to active projects by RLS. Worker project entries continue to use the dedicated `evo_worker_project_work_entries` view, which returns only the authenticated active worker's own entries.
- Desktop navigation no longer hides Projects from workers, and the mobile navigation includes a direct Projects shortcut.
- Worker login, roles, other page permissions, report flows, and RLS policies were not changed. No Supabase schema or policy changes were made.
- Regression checks now guard the worker access boundary and ensure project visibility does not expose contract prices.
