"use strict";

const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const app = read("assets/app.js");
const indexHtml = read("index.html");
const teamPlanningApi = read("api/team-planning.js");
const teamPlanningMigration = read("supabase/migrations/20261120200000_evo_daily_team_vehicle_planning.sql");
const teamAssignmentFunction = read("supabase/migrations/20261120200500_evo_atomic_daily_team_assignment.sql");
const reportTeamMigration = read("supabase/migrations/20261120201000_link_reports_to_daily_teams.sql");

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

const interventionRegister = section(app, "async function renderProjectInterventions", "async function openGponExpansion");
assert.match(interventionRegister, /not\("source_intervention_task_id",\s*"is",\s*null\)/,
  "intervention archive must include only reports linked to intervention tasks");
assert.match(interventionRegister, /filter\(t\s*=>\s*reports\.has\(t\.id\)\)/,
  "only completed tasks with an archived report may contribute to the displayed total");
assert.match(interventionRegister, /evo_intervention_finance/,
  "intervention-only finance ledger must supply the intervention totals");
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
assert.match(installationBilling, /unit_price\s*=\s*39\.50/i,
  "combined installation contract position must be priced at €39.50");
assert.match(installationBilling, /'42\.0\+43\.0'/,
  "billing must emit one combined 42.0 + 43.0 line per installation");
assert.match(installationBilling, /quantity,\s*unit_price_snapshot[\s\S]*?1,\s*39\.50/i,
  "one completed installation must be billed once at €39.50");
assert.ok(installationBilling.includes("source_line_key in ('42.0','43.0')"),
  "both previous contract line keys must be recognized for historical voiding");
assert.ok(installationBilling.includes("set billing_status = 'void'"),
  "old two-line installation postings must be voided and retained for audit");
assert.match(installationBilling, /where i\.status = 'completed'[\s\S]*?on conflict \(source_module, source_record_id, source_line_key\)/,
  "completed installations must be backfilled idempotently as one combined line");

console.log("PASS installation tariff regression guards (positions 42.0 + 43.0 combined, €39.50 once per installation, old lines voided, idempotent backfill).");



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

const workerManagementApi = read("api/workers/manage.js");
assert.match(workerManagementApi, /userClient\.auth\.getUser\(token\)/,
  "worker account management must verify the current session");
assert.match(workerManagementApi, /profile\.role!=="admin"/,
  "worker account administration must remain restricted to an active administrator");

console.log("PASS API authorization regression guards (JWT, active profiles, role separation, intervention ownership, atomic completion).");


const controlCenter = section(app, "async function renderAdminControlCenter()", "async function render(){");
assert.match(app, /control:"Qendra e kontrollit EVO"/,
  "the administrator control center must have a stable page title and route");
assert.match(controlCenter, /if\(!admin\(\)\)/,
  "the control center must independently enforce administrator-only access");
for (const page of ["projects","finances","positions","workers","materials","priorities","installations","reports"]) {
  assert.ok(controlCenter.includes('"'+page+'"'), "control center must link to the existing "+page+" module");
}
assert.match(controlCenter, /from\("evo_change_audit"\)\.select\("id,table_name,record_id,operation,actor_id,changed_at"\)/,
  "the control center must read the existing audit log without modifying it");
assert.match(controlCenter, /data-control-page/,
  "control center module shortcuts must be interactive");
assert.match(app, /async function runAdminCommand\(raw\)/,
  "the administrator control center must accept text commands");
assert.match(app, /createProject=input\.match/,
  "the text assistant must support opening a prefilled project form");
assert.match(app, /createWorker=input\.match/,
  "the text assistant must support opening a prefilled worker form");
assert.match(app, /createPosition=input\.match/,
  "the text assistant must support opening a prefilled position form");
assert.match(app, /Asgjë nuk u ruajt ende/,
  "text commands must not silently persist changes before administrator confirmation");
assert.match(app, /if\(!admin\(\)\)return \{ok:false,message:/,
  "text command execution must independently enforce administrator access");

assert.match(read("index.html"), /data-page="control"[^>]*>[\s\S]*?Qendra e kontrollit EVO/,
  "the control center must be available in the administrator navigation");
console.log("PASS administrator control center guards (admin-only, existing modules, read-only audit history, navigation).");

const adminCommands = section(app, "function normalizeAdminCommand(value){", "async function renderAdminControlCenter(){");
const slash = String.fromCharCode(92);
assert.ok(adminCommands.includes("replace(/["+slash+"u0300-"+slash+"u036f]/g,\"\")"),
  "admin commands must normalize Albanian diacritics");
assert.ok(adminCommands.includes("replace(/"+slash+"s+/g,\" \")"),
  "admin commands must normalize whitespace");
assert.ok(adminCommands.includes("projekt"+slash+"s*:"),
  "project creation command must accept whitespace before the colon");
assert.ok(adminCommands.includes("punetor"+slash+"s*:"),
  "worker creation command must accept whitespace before the colon");
assert.ok(adminCommands.includes("pozicion"+slash+"s*:"),
  "position creation command must accept whitespace before the colon");

console.log("PASS admin command regression guards (Albanian diacritics, whitespace, project/worker/position command parsing).");

const liveAdminChecks = section(app, "async function runAdminCommand(raw){", "async function renderAdminControlCenter(){");
assert.match(liveAdminChecks, /sa projekte aktive[\s\S]*?await refresh\(\)/,
  "admin project KPI commands must refresh data before reporting counts");
assert.match(liveAdminChecks, /sa punetor[\s\S]*?await refresh\(\)/,
  "admin worker KPI commands must refresh data before reporting counts");
assert.match(liveAdminChecks, /sa raporte ne pritje[\s\S]*?await refresh\(\)/,
  "admin pending-report KPI commands must refresh data before reporting counts");
assert.match(liveAdminChecks, /kontrollo gjendjen[\s\S]*?await refresh\(\)[\s\S]*?cache\.workerDiagnostic\?\.error[\s\S]*?cache\.catalogDiagnostic[\s\S]*?cache\.priorityError[\s\S]*?cache\.installationError/,
  "admin status command must refresh and surface worker, catalog, intervention and installation errors");
assert.match(app, /cache\.refreshDiagnostic=String\(e\?\.message/,
  "failed refreshes must be visible to the administrator instead of looking like zero counts");

assert.match(app, /function adminUnmappedBillableReportLines\(\)/,
  "the control center must calculate approved billable lines missing contract linkage or price");
assert.match(liveAdminChecks, /adminUnmappedBillableReportLines\(\)/,
  "the admin status command must include contract-pricing diagnostics");
assert.match(controlCenter, /Rreshta financiarë për verifikim/,
  "the control center must visibly surface approved billable lines requiring contract review");

assert.ok(reportTeamMigration.includes("ADD COLUMN IF NOT EXISTS team_id uuid REFERENCES public.evo_teams"),
  "daily reports must retain a link to the scheduled team");
assert.match(reportTeamMigration, /AFTER INSERT OR UPDATE OR DELETE ON public\.evo_team_daily_members/,
  "daily team changes must synchronize existing report team links");
assert.match(app, /data-label="Ekipi"/,
  "the administrator report archive must display the assigned team");
assert.match(app, /cache\.teams=teamData\.teams/,
  "the admin refresh must load team labels for report grouping");
assert.match(app, /async function teamPlanningApi\(payload\)/,
  "daily team planning must use the authenticated server API");
assert.match(app, /async function renderTeamPlanning\(/,
  "admin must have a daily team and vehicle planning screen");
assert.match(app, /page==="teams"/,
  "team planning must be reachable as a page");
assert.match(indexHtml, /data-page="teams"/,
  "team planning must be present in admin navigation");
assert.match(teamPlanningApi, /action==="my_assignment"/,
  "workers must be able to retrieve their own daily team assignment");
assert.match(teamPlanningApi, /eq\("worker_id",userData\.user\.id\)/,
  "worker assignment lookup must be scoped to the authenticated user ID");
assert.match(app, /function dashboardTeamAssignmentHtml\(\)/,
  "the worker dashboard must display the daily team assignment");
assert.match(teamPlanningApi, /role!=="admin"/,
  "team planning API must reject non-admin users");
assert.match(teamAssignmentFunction, /SECURITY DEFINER/,
  "daily team assignment must run only through the restricted server-side security-definer function");
assert.match(teamAssignmentFunction, /role='admin'/,
  "the atomic assignment function must validate the active administrator");
assert.ok(teamAssignmentFunction.indexOf("DELETE FROM public.evo_team_daily_members") >= 0 &&
  teamAssignmentFunction.indexOf("DELETE FROM public.evo_team_daily_members") < teamAssignmentFunction.indexOf("INSERT INTO public.evo_team_daily_members"),
  "daily team membership replacement must delete and then insert within one database function");
assert.match(teamPlanningApi, /evo_save_daily_team_assignment/,
  "daily assignments must use the atomic database function");
assert.match(teamPlanningMigration, /UNIQUE\(worker_id,\s*work_date\)/,
  "a worker must not be assigned to two teams on the same day");
assert.match(teamPlanningMigration, /UNIQUE\(vehicle_id,\s*work_date\)/,
  "a vehicle must not be assigned to two teams on the same day");
assert.match(teamPlanningMigration, /REVOKE ALL ON public\.evo_teams/,
  "team planning tables must not be directly exposed to client roles");

console.log("PASS live admin diagnostics regression guards (fresh KPIs and surfaced module read errors).");


const coreAuditMigration = read("supabase/migrations/20261120182000_extend_audit_to_core_operational_records.sql");
for (const table of ["projects", "work_reports", "evo_priority_tasks", "evo_installations"]) {
  assert.match(coreAuditMigration, new RegExp("DROP TRIGGER IF EXISTS trg_evo_audit_change ON public\." + table, "i"),
    "core audit trigger must be safely replaceable for " + table);
  assert.match(coreAuditMigration, new RegExp("AFTER INSERT OR UPDATE OR DELETE ON public\." + table, "i"),
    "all core record mutations must be audited for " + table);
}
assert.match(coreAuditMigration, /EXECUTE FUNCTION public\.evo_capture_change_audit\(\)/,
  "core audit triggers must reuse the existing immutable audit capture function");
assert.match(coreAuditMigration, /does not change RLS, grants, or business data/i,
  "audit extension must not alter access policies or operational records");

console.log("PASS core audit coverage guards (projects, reports, priority tasks, installations; append-only audit function; no RLS/grant changes).");
