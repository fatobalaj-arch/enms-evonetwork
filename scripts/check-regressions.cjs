"use strict";

const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const app = read("assets/app.js");
const migration = read("supabase/migrations/20261120121504_intervention_archive_and_fdb_piece_tariff.sql");
const reconcile = read("supabase/migrations/20261120121558_reconcile_historical_fdb_intervention_position.sql");

function section(source, start, end) {
  const a = source.indexOf(start);
  assert.notEqual(a, -1, "missing section: " + start);
  const b = source.indexOf(end, a + start.length);
  assert.notEqual(b, -1, "missing section end: " + end);
  return source.slice(a, b);
}

const dailyReports = section(app, "async function renderProjectDailyReports", "async function renderProjectInterventions");
assert.match(dailyReports, /is\("source_intervention_task_id",\s*null\)/,
  "ordinary daily reports must exclude intervention archive rows");

assert.match(dailyReports, /contract_item_id/,
  "project report totals must distinguish official contract positions from legacy material prices");
assert.match(dailyReports, /financeApprovedItems\.reduce/,
  "project report totals must be calculated only from approved contract-linked items");
assert.match(dailyReports, /isMaterialEvidenceOnlyWorkItem/,
  "legacy material evidence must not be counted as contract realization");


const interventionRegister = section(app, "async function renderProjectInterventions", "async function openGponExpansion");
assert.match(interventionRegister, /not\("source_intervention_task_id",\s*"is",\s*null\)/,
  "intervention archive must include only reports linked to intervention tasks");
assert.match(interventionRegister, /filter\(t\s*=>\s*reports\.has\(t\.id\)\)/,
  "only completed tasks with an archived report may contribute to the displayed total");
assert.match(interventionRegister, /evo_intervention_finance/,
  "intervention-only finance ledger must supply the intervention totals");

assert.match(interventionRegister, /admin\(\)\?"evo_admin_work_report_items":"evo_worker_work_report_items"/,
  "worker intervention archive must use the own-report price-free view");
assert.match(app, /const sourceTable=table==="work_reports"\?workReportsSource\(\):table==="work_report_items"\?\(admin\(\)\?"evo_admin_work_report_items":"evo_worker_work_report_items"\):table/,
  "report cache must read role-scoped views instead of revoked base-table SELECT");
const workerItemsMigration = read("supabase/migrations/20261121233000_harden_worker_report_items_view.sql");
assert.match(workerItemsMigration, /security_invoker = true[\s\S]*?private\.evo_worker_list_work_report_items/,
  "worker item view must use invoker security and an explicitly scoped private reader");
assert.doesNotMatch(app, /db\.from\("evo_installations"\)/,
  "project detail and closeout must not bypass the secured installation API");
assert.doesNotMatch(app, /db\.from\("evo_priority_tasks"\)/,
  "project closeout must not bypass the secured intervention API");
assert.match(app, /installationApi\(\{action:"list"\}\)/,
  "project detail and closeout must load installations through the authorized API");
assert.match(app, /priorityApi\(\{action:"list"\}\)/,
  "project closeout must load intervention tasks through the authorized API");
const catalogMappingGrant = read("supabase/migrations/20261121234500_grant_admin_read_catalog_contract_mappings.sql");
assert.match(catalogMappingGrant, /grant select on table public\.evo_catalog_contract_mappings to authenticated/i,
  "catalog-contract mappings must have SELECT granted so the existing admin-only RLS policy can authorize the closeout query");
assert.match(interventionRegister, /admin\(\)\s*\?/,
  "financial amounts must remain admin-only in the intervention register");

assert.match(migration, /on conflict\s*\(source_intervention_task_id\)[\s\S]*?do nothing/i,
  "intervention archive creation must be idempotent by source task");
assert.match(migration, /evo_complete_intervention_report/,
  "intervention completion must be wired through the atomic completion function");
assert.match(migration, /then 2\.10::numeric/i,
  "the confirmed FDB-per-piece tariff fallback must remain €2.10");
assert.match(migration, /source_intervention_task_id is not null/,
  "legacy FDB exception must be limited to intervention archive rows");
assert.match(reconcile, /where fi\.intervention_finance_id=v_finance_id[\s\S]*?and fi\.position_id=v_contract_position_id/,
  "historical FDB reconciliation must verify the official contract-priced position before moving the line");

console.log("PASS intervention archive regression guards (daily separation, source linkage, totals, admin-only pricing, idempotency, FDB tariff).");

const installationBilling = read("supabase/migrations/20261120124000_combine_installation_positions_42_43_tariff_3950.sql");
const installationTariffRestore = read("supabase/migrations/20261120225500_restore_contract_installation_positions_42_43.sql");
assert.match(installationTariffRestore, /unit_price = 39\.50/i,
  "the approved combined installation tariff must remain €39.50");
assert.match(installationTariffRestore, /'42\.0\+43\.0'/,
  "one completed installation must be represented by one combined 42.0 + 43.0 ledger row");
assert.match(installationTariffRestore, /quantity, unit_price_snapshot[\s\S]*?1, 39\.50, 'posted'/i,
  "one completed installation must be billed exactly once at €39.50");
assert.match(installationTariffRestore, /source_line_key in \('42\.0','43\.0'\)/,
  "legacy 42.0 and 43.0 component rows must be voided and retained for audit");
assert.match(installationTariffRestore, /on conflict \(source_module, source_record_id, source_line_key\)[\s\S]*?unit_price_snapshot = 39\.50[\s\S]*?billing_status = 'posted'/i,
  "installation reconciliation must be idempotent and restore one combined €39.50 row");
assert.match(installationTariffRestore, /where i\.status = 'completed'[\s\S]*?on conflict \(source_module, source_record_id, source_line_key\)/,
  "completed installations must be backfilled without duplicate ledger rows");
assert.doesNotMatch(installationTariffRestore, /39\.90|v_item43|source_line_key = '43\.0'/,
  "the active installation billing rule must not regress to separate €39.90 component billing");
assert.match(app, /const completedInstallations=cache\.installations\.filter\(x=>x\.status==="completed"\)/,
  "completed installation count must come from unique installation records, not billing components");
assert.match(app, /const installationTotal=installationBilling\.reduce\(\(sum,x\)=>sum\+Number\(x\.total_amount\|\|0\),0\)/,
  "installation finance total must sum the single combined €39.50 ledger row per installation");
assert.match(app, /const count=completedInstallations\.filter\(x=>x\.batch_id===batchId\)\.length/,
  "installation list counts must count each completed installation once");
assert.match(installationBilling, /source_line_key in \('42\.0','43\.0'\)/,
  "the original installation migration must retain legacy component keys for safe voiding");
console.log("PASS installation tariff regression guards (one combined 42.0 + 43.0 line at €39.50, legacy component rows voided, idempotent backfill).");


const dashboardRender = section(app, "async function render(){", "let gponExpansionRecords");
assert.match(dashboardRender, /if\(page==="dashboard"\)[\s\S]*?dashboardInterventionsHtml\(\)/,
  "the main dashboard must render the shared interventions list for workers and admins");

const refresh = section(app, "async function refresh(){", "async function interventionExpenseApi");
assert.match(refresh, /priorityApi\(\{action:"list"\}\)/,
  "dashboard refresh must fetch the intervention list");
assert.match(refresh, /cache\.priorityTasks=pd\.tasks\|\|\[\]/,
  "fetched interventions must populate the dashboard cache before render");

assert.match(dashboardRender, /else if\(page==="finances"\)\{\s*if\(!admin\(\)\)\{go\("dashboard"\);return\}/,
  "workers opening the finance route directly must be redirected to the dashboard");

const financeManagement = section(app, "async function renderFinanceManagement(){", "async function ");
assert.match(financeManagement, /^async function renderFinanceManagement\(\)\{\s*if\(!admin\(\)\)/,
  "finance management must retain its independent administrator-only guard");
assert.match(financeManagement, /const expenseTaskIds=new Set\(interventionExpenseReports\.filter\(x=>x\.status==="approved"\)\.map\(x=>x\.priority_task_id\)\)/,
  "pending or rejected intervention reports must not suppress legacy finance totals in either finance view");

const dashboardInterventions = section(app, "function dashboardInterventionsHtml(){", "function priorityExpenseFormHtml");
assert.match(dashboardInterventions, /data-priority-claim/,
  "workers must retain the take-responsibility control on open interventions");
assert.match(dashboardInterventions, /data-intervention-close-form/,
  "workers must retain the intervention completion/report form");
assert.match(dashboardInterventions, /Merr përsipër/,
  "the worker claim action label must remain available");
assert.match(dashboardInterventions, /Ruaj raportin dhe mbyll intervenimin/,
  "the worker completion action must remain available");

console.log("PASS worker dashboard and finance access regression guards (shared interventions, refresh loading, worker finance redirect, admin finance guard, claim and completion controls).");

const legacyEventsSecurity = read("supabase/migrations/20261120170608_secure_legacy_intervention_events_service_role_only.sql");
assert.match(legacyEventsSecurity, /drop policy if exists evo_intervention_events_authenticated_read/i,
  "legacy intervention event history must not be readable by every authenticated user");
assert.match(legacyEventsSecurity, /revoke all privileges on table public\.evo_intervention_events\s+from anon, authenticated/i,
  "legacy intervention event table must remain inaccessible to anon and authenticated roles");
assert.match(legacyEventsSecurity, /grant all privileges on table public\.evo_intervention_events\s+to service_role/i,
  "legacy intervention event server-side operations must remain available to service_role");
assert.doesNotMatch(legacyEventsSecurity, /grant\s+select\s+on\s+table\s+public\.evo_intervention_events\s+to\s+authenticated/i,
  "no broad authenticated read grant may be reintroduced for legacy intervention events");

console.log("PASS legacy intervention-event security guards (authenticated read removed, service-role-only access preserved).");

const priorityApi = read("api/priority-tasks.js");
assert.match(priorityApi, /auth\.getUser\(token\)/,
  "priority task API must validate the Supabase JWT before service-role access");
assert.match(priorityApi, /p\.is_active===false/,
  "priority task API must reject inactive profiles");
assert.match(priorityApi, /if\(p\.role!=="admin"\)/,
  "priority task creation and release must remain admin-only");
assert.match(priorityApi, /if\(p\.role!=="worker"\)/,
  "priority task claim and completion must remain worker-only");
assert.match(priorityApi, /task\.claimed_by!==auth\.user\.id/,
  "only the worker who claimed an intervention may complete it");
assert.match(priorityApi, /evo_complete_intervention_report/,
  "intervention completion must keep using the atomic financial-report RPC");

const interventionExpensesApi = read("api/intervention-expenses.js");
assert.match(interventionExpensesApi, /auth\.getUser\(token\)/,
  "intervention expense API must validate the Supabase JWT");
assert.match(interventionExpensesApi, /profile\.role !== "admin"/,
  "intervention expense review and finance reads must remain admin-only");

const installationsApi = read("api/installations.js");
assert.match(installationsApi, /auth\.getUser\(token\)/,
  "installation API must validate the Supabase JWT");
assert.match(installationsApi, /profile\.is_active===false/,
  "installation API must reject inactive profiles");
assert.match(installationsApi, /profile\.role!=="worker"/,
  "installation claim and worker status actions must enforce the worker role");

const reportsApi = read("api/reports.js");
assert.match(reportsApi, /auth\.getUser\(token\)/,
  "reports API must validate the Supabase JWT");
assert.match(reportsApi, /profile\.is_active === false/,
  "reports API must reject inactive profiles");
assert.match(reportsApi, /lot4_ferizaj_catalog[\s\S]*?Punët ndërtimore dhe profesionale/,
  "report form options must use only the official construction/professional contract catalog");
assert.match(reportsApi, /source_catalog_id[\s\S]*?officialCatalogIds/,
  "report form options must exclude legacy material positions not linked to the official catalog");
assert.match(app, /catalog_scope:"official-contract-v1"/,
  "worker offline report options must be tagged as official-catalog-only");
assert.match(app, /saved\?\.catalog_scope==="official-contract-v1"/,
  "offline report restore must reject legacy unscoped cached positions");
assert.match(app, /Workers receive only the official contract catalogue through the authenticated reports API/,
  "worker panel refresh must use the same official report catalog API as the report form");
assert.doesNotMatch(app, /positions=allPositions\.filter\(p=>p\.is_active!==false&&p\.source_catalog_id\)/,
  "worker panels must not expose every legacy position with a catalog reference");

const workerManagementApi = read("api/workers/manage.js");
assert.match(workerManagementApi, /userClient\.auth\.getUser\(token\)/,
  "worker account management must verify the current session");
assert.match(workerManagementApi, /profile\.role!=="admin"/,
  "worker account administration must remain restricted to an active administrator");

console.log("PASS API authorization regression guards (JWT, active profiles, role separation, intervention ownership, atomic completion).");

const installationCatalogGuard = read("supabase/migrations/20261120224000_hide_separate_installation_component_from_work_report_catalog.sql");
assert.match(installationCatalogGuard, /lc\.code\s*=\s*'43'/,
  "the standalone 43.0 installation component must be identified by the official catalog code");
assert.match(installationCatalogGuard, /lc\.category\s*=\s*'Punët ndërtimore dhe profesionale'/,
  "only the official construction/professional catalog item may be deactivated");
assert.match(installationCatalogGuard, /from public\.work_report_items[\s\S]*?raise exception/,
  "historical use of position 43.0 must stop the migration instead of altering existing reports");
assert.match(installationCatalogGuard, /set is_active\s*=\s*false/i,
  "the standalone 43.0 option must be hidden from new work reports without deleting history");
console.log("PASS combined installation catalog guard (43.0 remains historical contract data and cannot be billed as a separate new work-report line).");

const projectCloseout = section(app, 'const projectSelect=$("kolaudProject")', "async function renderFinanceManagement");
assert.match(projectCloseout, /source_intervention_task_id",\s*null/,
  "intervention archive work reports must not be counted again as ordinary approved reports in closeout");
assert.match(projectCloseout, /evo_intervention_finance_items/,
  "project closeout must load priced intervention finance line items");
assert.match(projectCloseout, /evo_intervention_expense_reports/,
  "project closeout must load approved intervention expense reports");
assert.match(projectCloseout, /evo_intervention_expense_report_items/,
  "project closeout must load approved intervention expense line items");
assert.match(projectCloseout, /status==="approved"&&projectTaskIds.has/,
  "only approved reports belonging to completed interventions in the selected project may enter closeout");
assert.match(projectCloseout, /key:"intervention-expense:"/,
  "approved new-module intervention expense lines must be represented in closeout");
assert.match(projectCloseout, /evo_catalog_contract_mappings/,
  "closeout must use official catalog-to-contract mappings before falling back to text matching");
assert.match(projectCloseout, /catalogItemIds\.map\(id=>catalogContractMap\.get\(id\)\)/,
  "positions with an official catalog mapping must be matched automatically to their contract item");
assert.match(projectCloseout, /source_catalog_id/,
  "work and intervention positions must carry their catalog identity into closeout");
assert.match(projectCloseout, /key:"intervention:"/,
  "closed intervention finance lines must be represented once in project closeout");
assert.match(projectCloseout, /filter\(x=>x\.is_active===false\)/,
  "only completed interventions may contribute to project closeout");
assert.match(projectCloseout, /!tasksWithExpenseReports\.has\(x\.priority_task_id\)/,
  "legacy and new intervention finance sources must not bill the same task twice");
assert.match(projectCloseout, /const tasksWithExpenseReports=new Set\(projectExpenseReports\.map\(x=>x\.priority_task_id\)\)/,
  "only approved intervention expense reports may suppress legacy finance rows in closeout");
assert.match(projectCloseout, /projectInterventionFinanceIds/,
  "intervention finance lines must be scoped to the selected project");
console.log("PASS project closeout guards (closed intervention finance included, pending intervention reports excluded, project scoping and no double count).");



const gponBillingMigration = read("supabase/migrations/20261121180000_generalize_gpon_project_positions_and_billing.sql");
assert.match(gponBillingMigration, /evo_ensure_gpon_project_position/,
  "GPON expansion records must create project positions through the shared, project-agnostic resolver");
assert.match(gponBillingMigration, /after insert or update of project_id, item_name, category, unit/i,
  "new GPON expansion records must automatically synchronize into the project catalogue");
assert.match(gponBillingMigration, /update public\.project_positions pp[\s\S]*?p\.status = 'active'/i,
  "existing active projects must be reconciled through the same contract-position resolver");
assert.match(gponBillingMigration, /create or replace function public\.evo_sync_project_position_contract_price/i,
  "contract price snapshots must be persisted only after the project-position row exists");
assert.match(gponBillingMigration, /after insert or update of contract_item_id, project_id, unit, name/i,
  "project-position contract prices must be synchronized by an after-row trigger");
assert.match(gponBillingMigration, /if v_contract_id is null then[\s\S]*?Keep historical contract links intact/i,
  "temporarily unassigned projects must not erase historical contract-position links");
assert.match(gponBillingMigration, /source_module = 'gpon'/,
  "approved GPON work must enter the central billing ledger");
assert.match(gponBillingMigration, /v_report_status <> 'approved'/,
  "GPON billing must be suppressed when a report is not approved");
assert.match(gponBillingMigration, /after update of status or delete on public\.evo_gpon_reports/i,
  "deleting a GPON report must void its ledger postings instead of leaving orphaned recognized revenue");
assert.match(gponBillingMigration, /v_count > 1[\s\S]*?v_qualification_id := null/i,
  "ambiguous duplicate global positions must not be attached arbitrarily");
assert.match(gponBillingMigration, /set billing_status = 'void'/,
  "returning or deleting GPON work must reverse the ledger entry without deleting history");
assert.match(gponBillingMigration, /on conflict \(source_module, source_record_id, source_line_key\)/i,
  "GPON billing must be idempotent by report and source line");
assert.match(gponBillingMigration, /approved_unit_price/,
  "GPON billing must use the approved price snapshot, not a later live contract price");
assert.match(gponBillingMigration, /fundore\|kapse flat\|pajisje ankoruese adss/i,
  "included accessories must remain implementation evidence and must not be billed as separate pieces");
assert.doesNotMatch(gponBillingMigration, /5135fc7f-bac1-4864-9487-c18d21995e78|e047440d-f683-40c8-9922-662f6a185c93/,
  "the shared GPON resolver must not contain project-specific IDs");

assert.match(app, /gponBilling=billingEntries\.filter\(x=>x\.source_module==="gpon"\)/,
  "the finance overview must read approved GPON totals from the central billing ledger");
assert.match(app, /const gponTotal=gponBilling\.reduce\(/,
  "director-wide GPON realization must use the central ledger total");
assert.match(app, /const gpAmount=gponBilling\.filter\(x=>x\.project_id===p\.id\)/,
  "per-project GPON realization must use the same central ledger");
assert.doesNotMatch(app, /a40660b1-d9f6-461a-b1a1-9b201d3d577a/,
  "the finance overview must not hardcode one contract's cable tariff item ID");
assert.match(app, /db\.from\("evo_gpon_expansion_records"\)\.select/,
  "the finance overview must read GPON implementation evidence independently of approved billing");
assert.match(app, /Evidenca e zgjerimit GPON – jo faturim/,
  "the finance overview must label raw GPON expansion evidence as non-billable until approved reports exist");
assert.match(app, /Shfaq të gjitha evidencat GPON/,
  "the finance overview must expose the underlying project evidence rows for audit");

console.log("PASS generalized GPON and project contract engine guards (project-agnostic catalogue sync, unit-safe contract mapping, after-row price persistence, approval-gated idempotent billing, accessory evidence, central finance ledger).");
