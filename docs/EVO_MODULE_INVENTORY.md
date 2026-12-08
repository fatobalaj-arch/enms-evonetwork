# EVO module inventory

Inventory derived from the current `main` source tree and route/table references inspected on 2026-12-08. This is a map for structural audit, not a claim that every end-to-end workflow has been accepted by the director.

## Client and assets

| Component | Responsibility | Current dependency |
|---|---|---|
| `index.html` | Application shell and embedded layout | Loads the browser assets below |
| `assets/app.js` | Main admin/worker UI, navigation, forms and API calls | 8 API route families |
| `assets/evo-report-intelligence.js` | Deterministic text/unit interpretation helpers | Used by report workflows |
| `assets/evo-core-panel.js` | Admin-only health panel | `GET /api/evo-core` |
| `assets/evo-one.css` | Shared UI theme and responsive styling | Main app shell |
| `public-sw.js` | PWA service worker/cache behavior | Must not cache API responses |

Observed source sizes: `index.html` ≈236 KB; `assets/app.js` ≈446 KB; `assets/evo-report-intelligence.js` ≈17 KB; `assets/evo-core-panel.js` ≈5.5 KB. The client is currently a large monolithic browser application, not a component-bundled frontend.

## API route ownership

| Route | Functional owner | Main database objects observed |
|---|---|---|
| `/api/workers/manage` | Worker account/admin management | `profiles`, `work_reports`, `work_report_items` |
| `/api/reports` | Daily work report submission and retrieval; report intelligence and contract linkage | `profiles`, `projects`, `work_positions`, `evo_project_subprojects`, `work_reports`, `work_report_items`, `evo_contracts`, `evo_contract_items`, `evo_catalog_contract_mappings`, `evo_work_report_intelligence_items` |
| `/api/gpon/reports` | GPON reports, project qualification positions and formal finalization | `evo_gpon_reports`, `evo_gpon_report_items`, `evo_gpon_report_events`, `evo_gpon_finalizations`, `evo_gpon_finalization_items`, `project_positions`, `evo_project_subprojects`, `projects` |
| `/api/installations` | Installation batches, publishing, claiming, status and event history | `evo_installations`, `evo_installation_batches`, `evo_installation_entries`, `evo_installation_events`, `profiles`, `push_subscriptions` |
| `/api/priority-tasks` | Director priority tasks and worker intervention lifecycle | `evo_priority_tasks`, `evo_priority_task_updates`, `projects`, `evo_project_subprojects`, `work_positions`, `evo_contracts`, `evo_contract_items`, `evo_catalog_contract_mappings`, `push_subscriptions` |
| `/api/intervention-expenses` | Intervention expense submission, review and pricing evidence | `evo_intervention_expense_reports`, `evo_intervention_expense_report_items`, `evo_priority_tasks`, `work_positions`, `profiles` |
| `/api/director-notices` | Director daily notices and worker acceptance/completion status | `evo_director_daily_reports`, `evo_director_daily_report_status`, `profiles` |
| `/api/push/subscribe` | Worker/browser push subscription | `profiles`, `push_subscriptions` |
| `/api/push/send-reminders` | Scheduled daily-report reminders and delivery tracking | `profiles`, `work_reports`, `push_subscriptions`, `push_reminder_runs`, `push_reminder_deliveries` |
| `/api/evo-core` | Admin-only read-only operational health endpoint | `profiles`, `evo_contract_settings`, `evo_contracts`, plus read-only counts of core operational tables |

The route modules perform server-side bearer-token verification. Admin routes also inspect the active profile/role. Recheck every route's authorization before moving shared logic or changing table grants.

## Shared server libraries

| Library | Responsibility |
|---|---|
| `lib/evo-core.cjs` | Deterministic source/config/syntax health audit and manual repair queue |
| `lib/evo-intelligence.cjs` | Shared deterministic report interpretation and normalization |
| `lib/evo-intervention-materials.cjs` | Shared intervention material classification helpers |

## Database domains and source-of-truth boundaries

| Domain | Main objects | Boundary to preserve |
|---|---|---|
| Identity and roles | `profiles`, Supabase Auth | Role and active status must be verified server-side |
| Projects and subprojects | `projects`, `evo_project_subprojects`, `project_positions` | Every project uses its own `contract_id`; subproject references must match their parent project |
| Official contract and catalog | `evo_contracts`, `evo_contract_items`, `lot4_ferizaj_catalog`, `evo_catalog_contract_mappings`, `work_positions` | Official contract/catalog price is the billing source of truth; do not invent mappings or mix material and work namespaces |
| Daily work reports | `work_reports`, `work_report_items`, `evo_work_report_intelligence_items` | Preserve source report, approval state, exact units, contract mapping and immutable price snapshots |
| GPON expansion | `evo_gpon_reports`, `evo_gpon_report_items`, `evo_gpon_expansion_records`, `evo_gpon_finalizations` | Separate offered, approved and finalized quantities; preserve source evidence and project identity |
| Installations | `evo_installation_batches`, `evo_installations`, `evo_installation_entries`, `evo_installation_events` | Claiming must be exclusive; retain batch/source IDs and event history |
| Interventions | `evo_priority_tasks`, `evo_priority_task_updates`, `evo_intervention_expense_reports` | Keep the intervention ticket lifecycle distinct from the selected project where work is reported |
| Finance and closeout | `evo_billing_entries`, `evo_project_finance`, `evo_project_payments`, `evo_project_closeout_state`, `evo_project_closeout_mappings` | Posted/voided billing history is retained; closeout uses the project's own contract and a current reconciled snapshot |
| Payroll | `evo_worker_salary_settings`, `evo_worker_payroll` | Payroll is separate from project billing; salary changes are effective-dated and must not rewrite paid history |
| Push and notices | `push_subscriptions`, `push_reminder_runs`, `push_reminder_deliveries`, director notice tables | Delivery is idempotent and separate from the report's business record |

## Background processing

- Supabase Edge Function: `supabase/functions/evo-project-closeout-worker/index.ts` — refreshes project closeout snapshots.
- The live Supabase project currently reports this Edge Function as ACTIVE.
- GitHub workflows include quality gates, EVO CORE health, monthly backup, and schema-baseline snapshot workflows. Their branch filters and permissions must be reviewed together.

## Structural risks to address incrementally

1. Main client logic is concentrated in `assets/app.js`; a broad rewrite risks breaking many screens at once.
2. Report, GPON, intervention and installation modules all touch project/contract concepts. Shared validation and source-of-truth ownership need to remain consistent.
3. The repository has multiple overlapping quality workflows with different branch filters.
4. Migration history and repository migration filenames are not fully reconciled; no migration push is safe until the mismatch is explained.
5. The live project-closeout guard is missing stricter checks present in the repository migration; a corrective migration is staged on the audit branch only.


## Verified issue and staged correction
The Intervenimet closeout snapshot currently contains one price conflict for legacy source position `LOT4-31.3`: the old worker truncates the decimal suffix and resolves to contract item 31.1. The official contract has item 31.3 at the source snapshot's €0.32/m. Both the client closeout path and background closeout worker have been updated on the audit branch to match decimal codes exactly and to reject ambiguous integer-only matches. Regression guards were updated but not executed. Production code, Edge Function, and financial records remain unchanged.


## Owner and release authorization boundary
- The Production owner identity is stored in `private.evo_owner_identity`; `public.is_admin()` delegates to the database owner check and is available to authenticated callers only.
- The audit branch adds `lib/evo-owner-auth.cjs`, which invokes `public.is_admin()` using the request's authenticated anon-key client. It fails closed on RPC errors.
- Admin-capable service-role API routes use this helper before privileged operations. Worker requests continue through their existing worker role paths.
- The Production owner-boundary migration is preserved in this repository under its actual applied version, `20261208150440_evo_private_owner_boundary_20261208.sql`.
- These API changes are not deployed. Do not configure or expose an owner UUID in browser code; the database remains the owner identity source of truth.


## Cable work classification boundary
The report-intelligence parser is the source for method-based cable mapping: pulled in duct `29.x`, blown in duct `30.x`, indoor/gallery `31.x`, aerial on poles `32.0`. Ambiguous or contradictory method text stays in manual review. The audit branch tightens this rule and updates the regression cases; no Production reports or prices are edited.


## GPON implemented material vs warehouse movements
Rahovica's completed network expansion evidence is stored in `evo_gpon_expansion_records`, separate from `evo_material_movements`. The project screen now labels completed cable metres as implemented material in the field, not generic reported quantity or warehouse consumption. The expansion register currently has no UI write path; do not add one until source ownership and approval rules are defined.


## GPON item-level traceability and FDB numbering
GPON report items currently use `position_id` links, but historical `position_code` values are null and source references/review states are embedded in free-text notes. KAPSE FLAT and Fundore are separate non-billable implemented-equipment categories and must remain separate. One two-unit FDB line is approved despite source evidence saying installation is unconfirmed. No FDB serial-number field exists; both the physical confirmation and numbering convention remain director decisions.
