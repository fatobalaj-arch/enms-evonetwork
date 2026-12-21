"use strict";

const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = process.cwd();
const read = (file) => {
  const direct = path.join(root, file);
  if (fs.existsSync(direct)) return fs.readFileSync(direct, "utf8");
  if (file.startsWith("supabase/migrations/")) {
    const archived = path.join(root, "supabase", "migration_archive", "2026-12-21", path.basename(file));
    if (fs.existsSync(archived)) return fs.readFileSync(archived, "utf8");
  }
  return fs.readFileSync(direct, "utf8");
};
const app = read("assets/app.js");
const priorityTaskApi = read("api/priority-tasks.js");
assert.match(app, /function evoWorkerCanOpenPage\(target\)[\s\S]*?return \["dashboard","priorities","installations","projects","reports","annualleave"\]/,
  "workers must retain personal work areas and access the active project registry without opening admin-only pages");
const workerProjects = section(app, "function projectTable(){", "window.deleteProjectFromAdmin");
assert.match(workerProjects, /p\.status!==\"archived\"/,
  "workers may see only non-archived projects supplied by the active-project RLS policy");
assert.doesNotMatch(workerProjects, /unit_price|contract_item_id|Çmimi|€/,
  "the worker project list must not display contract prices or financial fields");
assert.match(app, /const entriesTable=admin\(\)\?\"project_work_entries\":\"evo_worker_project_work_entries\"/,
  "workers must read only their own project work-entry view, not the administrator work-entry table");

assert.match(app, /const evoAdminOnlyPages=new Set\(\["core","workers","terms","finances","buildingbook","materials","guidelines","adminconfig"\]\)/,
  "administrative pages must be centrally classified as admin-only");
assert.match(app, /async function go\(p,fromPop=false\)[\s\S]*?if\(!admin\(\)&&\(!evoWorkerCanOpenPage\(p\)\|\|evoAdminOnlyPages\.has\(p\)\)\)p="dashboard"/,
  "worker access must be redirected before URL/history/navigation state changes, including deep links and back navigation");
assert.match(app, /async function render\(\)[\s\S]*?if\(!admin\(\)&&evoAdminOnlyPages\.has\(page\)\)\{await go\("dashboard"\);return;\}/,
  "render must independently reject direct attempts to open administrator-only pages");
assert.match(app, /function evoLandingPage\(\)[\s\S]*?profile\?\.role==="worker"&&evoAdminOnlyPages\.has\(requested\)/,
  "initial deep links to administrator pages must be normalized for worker sessions");
assert.match(app, /const sourceSheets=\(workbook\.SheetNames\|\|\[\]\)\.filter\(/,
  "Libri Ndërtimor import must enumerate every populated Excel sheet");
assert.match(app, /for\(const sheetName of sourceSheets\)/,
  "Libri Ndërtimor import must parse every populated sheet, not only the first");
assert.match(app, /sourceSheet:sheetName,sourceRow:i\+1/,
  "each imported Libri Ndërtimor line must retain its source sheet and row");
assert.match(app, /x\.sourceSheet\|\|\"\"/,
  "Libri Ndërtimor preview must display source sheet traceability");
assert.match(app, /përsëritet në projekt[\s\S]*?kontrollo nëse është pozicion i njëjtë apo rresht i dyfishuar/,
  "duplicate position codes across sheets must be flagged for review");
const index = read("index.html");
assert.match(index, /<button data-page="projects"><span>▣<\/span><span>Projektet<\/span><\/button>/,
  "workers must have a direct Projects shortcut in the mobile navigation");
assert.doesNotMatch(index, /#app\[data-role="worker"\] #nav button\[data-page="projects"\]/,
  "the worker desktop navigation must not hide the Projects page");
assert.match(index, /#app\[data-role="worker"\] #evoMobileNav\{grid-template-columns:repeat\(6,/,
  "the worker mobile navigation must allocate a slot for Projects");

const closeoutWorker = read("supabase/functions/evo-project-closeout-worker/index.ts");
const interventionSection = app.slice(app.indexOf("async function renderProjectInterventions("));
const interventionReportFields = interventionSection.match(/const reportFields=admin\(\)\?"([^"]+)":"([^"]+)"/);
assert.ok(interventionReportFields, "intervention report query must explicitly separate admin and worker fields");
assert.equal(interventionReportFields[1], "*", "admin intervention queries must use the guarded view projection, including when its columns evolve");
assert.doesNotMatch(interventionReportFields[2], /calculated_total/, "worker intervention view must not request financial totals");
assert.match(closeoutWorker, /String\(c\.item_code\|\|\"\"\)\.trim\(\)===exactItemCode/,
  "legacy intervention closeout must resolve the exact contract item code, including decimal suffixes such as 31.3");
assert.doesNotMatch(closeoutWorker, /Number\(c\.position_no\)===Number\(codePosition\)/,
  "legacy intervention closeout must not collapse 31.1, 31.2 and 31.3 into the same position number");
const intelligence = read("lib/evo-intelligence.cjs");
const intelligenceTests = read("tests/evo-intelligence.test.cjs");
const reportApi = read("api/reports.js");
const migration = read("supabase/migrations/20261120121504_intervention_archive_and_fdb_piece_tariff.sql");
const reconcile = read("supabase/migrations/20261120121558_reconcile_historical_fdb_intervention_position.sql");
const fdbApproval = read("supabase/migrations/20261122195000_allow_intervention_fdb_legacy_tariff_approval.sql");
const expenseSnapshotGuard = read("supabase/migrations/20261221130000_evo_intervention_expense_contract_snapshot_guard.sql");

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

assert.equal((expenseSnapshotGuard.match(/where id = v_task\.target_project_id/gi) || []).length, 2,
  "intervention expense submission and approval must both use the director-assigned target project, not the Intervenimet inbox project");
assert.match(expenseSnapshotGuard, /foreign key \(target_project_id\)[\s\S]*?references public\.projects\(id\)[\s\S]*?on delete restrict/i,
  "director-assigned intervention projects must remain referentially valid and cannot be deleted while referenced");

assert.match(fdbApproval, /source_intervention_task_id is not null/i,
  "the legacy FDB approval exception must be restricted to intervention-linked reports");
assert.match(fdbApproval, /lower\(btrim\(wp\.name\)\)='fdb'/i,
  "the legacy FDB approval exception must be restricted to the FDB position");
assert.match(fdbApproval, /i\.unit_price=2\.10::numeric/i,
  "the legacy FDB approval exception must retain only the confirmed €2.10 unit tariff");
assert.match(fdbApproval, /i\.contract_item_id is null/i,
  "the legacy FDB approval exception must not bypass a contract mapping for mapped positions");


assert.match(intelligence, /function normalizeText/,
  "global intelligence must normalize Albanian diacritics and punctuation");
assert.match(intelligence, /function analyzeWorkLine/,
  "global intelligence must expose conservative catalogue analysis");
assert.match(intelligence, /fuzzy_match_requires_approval/,
  "fuzzy matches must require approval and never silently auto-correct");
assert.match(intelligence, /function findDuplicateLines/,
  "global intelligence must expose duplicate-line detection");
assert.match(reportApi, /require\("\.\.\/lib\/evo-intelligence\.cjs"\)/,
  "daily report validation must reuse the shared intelligence engine");
assert.match(reportApi, /normalizeUnit\(item\.unit\)/,
  "daily report contract unit checks must use shared normalization");
assert.match(intelligenceTests, /unit_mismatch/,
  "intelligence regression tests must cover unit conflicts");
assert.match(intelligenceTests, /fuzzy_match_requires_approval|status, "review"/,
  "intelligence regression tests must ensure fuzzy phrases are not auto-matched");
console.log("PASS intervention archive regression guards (daily separation, source linkage, totals, admin-only pricing, idempotency, FDB tariff).");

const installationBilling = read("supabase/migrations/20261122203000_restore_two_line_installation_billing.sql");
assert.match(installationBilling, /item_code = '42\.0'[\s\S]*?unit = 'konsumator'/,
  "completed installations must resolve position 42.0 from the project's assigned contract");
assert.match(installationBilling, /item_code = '43\.0'[\s\S]*?unit = 'konsumator'/,
  "completed installations must resolve position 43.0 from the project's assigned contract");
assert.match(installationBilling, /'42\.0', v_project_id, v_contract_id[\s\S]*?v_item42\.unit_price/,
  "one completed installation must post the contract-native position 42.0 at its own contract price");
assert.match(installationBilling, /'43\.0', v_project_id, v_contract_id[\s\S]*?v_item43\.unit_price/,
  "one completed installation must post the contract-native position 43.0 at its own contract price");
assert.match(installationBilling, /source_line_key[\s\S]*?do update set[\s\S]*?unit_price_snapshot = excluded\.unit_price_snapshot/,
  "re-completion must restore each voided line idempotently using its own contract price");
assert.match(installationBilling, /old\.status = 'completed' and new\.status <> 'completed'[\s\S]*?billing_status = 'void'/,
  "reopening an installation must void both posted contract lines without deleting history");
assert.match(installationBilling, /after insert or update of status on public\.evo_installations/,
  "installation completion must trigger automatic two-position billing");
assert.match(installationBilling, /where i\.status = 'completed'[\s\S]*?on conflict \(source_module, source_record_id, source_line_key\)/,
  "already-completed installations must be restored idempotently with both separate contract lines");
assert.doesNotMatch(installationBilling, /39\.50|42\.0\+43\.0|Instalim i plotë i klientit/,
  "the retired combined €39.50 tariff must not be reintroduced");

console.log("PASS installation billing regression guards (one installation, separate contract positions 42.0 and 43.0, live contract prices, idempotent history, no composite tariff).");



const gponApi = read("api/gpon/reports.js");
assert.ok(gponApi.includes('if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(reportDate)'),
  "GPON report dates must validate actual YYYY-MM-DD digits, not a literal backslash-d sequence");

const dashboardRender = section(app, "async function render(){", "let gponExpansionRecords");
assert.match(dashboardRender, /else if\(page==="priorities"\)\{\s*renderPriorityTasks\(\);/,
  "the interventions page must render the shared three-stage intervention register");
assert.match(dashboardRender, /if\(page==="dashboard"\)\{[\s\S]*?directorPremiumSummaryHtml\(\)/,
  "the dashboard route must render the current director dashboard, while interventions remain a separate page");

const refresh = section(app, "async function refresh(){", "async function interventionExpenseApi");
assert.match(refresh, /priorityApi\(\{action:"list"\}\)/,
  "dashboard refresh must fetch the intervention list");
assert.match(refresh, /cache\.priorityTasks=pd\.tasks\|\|\[\]/,
  "fetched interventions must populate the dashboard cache before render");
assert.doesNotMatch(app, /Detyrë e re prioritare|Cakto detyrë prioritare/,
  "the separate priority-task feature and shortcut must not appear in the EVO UI");
assert.match(app, /<h3>Intervenim i ri<\/h3>/,
  "the intervention creation workflow must remain available under intervention terminology");

assert.match(dashboardRender, /else if\(page==="finances"\)\{\s*if\(!admin\(\)\)\{go\("dashboard"\);return\}/,
  "workers opening the finance route directly must be redirected to the dashboard");

const financeManagement = section(app, "async function renderFinanceManagement(){", "async function ");
assert.match(closeoutWorker, /norm\(r\.name\)==="fundore"[\s\S]*?String\(item\.code\)\.trim\(\)==="24\.2"[\s\S]*?10\.5mm/,
  "closeout worker must resolve Fundore to material catalog position 24.2");
assert.doesNotMatch(closeoutWorker, /accessory=\["fundore"/,
  "closeout worker must not classify Fundore as an accessory included in work position 32.0");
assert.match(financeManagement, /^async function renderFinanceManagement\(\)\{\s*if\(!admin\(\)\)/,
  "finance management must retain its independent administrator-only guard");

assert.match(app, /async function loadDefaultContractSettings\(\)/,
  "the Projects page must provide the default-contract settings panel");
assert.match(app, /if\(admin\(\)\)\{await loadDefaultContractSettings\(\);await renderProjectSubprojectManagement\(\);\}/,
  "the Projects page must await the contract settings panel before continuing its admin initialization");
assert.match(financeManagement, /Kontrata e zgjedhur këtu përdoret vetëm për projektet e reja/,
  "the finance contract selector must describe the deployed new-project-only behavior");
assert.match(financeManagement, /Vendos kontratën për projektet e reja/,
  "the finance contract action must not claim to reassign existing active projects");
assert.doesNotMatch(financeManagement, /Kontrata e zgjedhur këtu bëhet burimi automatik i çmimeve për çdo projekt aktiv/,
  "the finance contract selector must not imply that existing project contracts are rewritten");
assert.match(financeManagement, /data\?\.applies_to&&data\.applies_to!=="new_projects_only"/,
  "the finance contract UI must reject an unexpected server-side contract scope");
assert.match(financeManagement, /source_module==="historical_pdf_import"/,
  "posted historical PDF billing lines must be loaded from the central billing ledger");
assert.match(financeManagement, /historicalImportTotal[\s\S]*?workTotal[\s\S]*?historicalImportTotal/,
  "historical PDF billing must contribute to recognized work realization");
assert.match(financeManagement, /historicalAmount[\s\S]*?\+historicalAmount\+installationAmount/,
  "historical PDF billing must be included in the per-project recognized amount");
assert.match(financeManagement, /Importe historike \(PDF\)/,
  "the director finance overview must show historical PDF imports separately");

const dashboardInterventions = section(app, "function dashboardInterventionsHtml(){", "function priorityExpenseFormHtml");
assert.match(dashboardInterventions, /data-priority-claim/,
  "workers must retain the take-responsibility control on open interventions");
assert.doesNotMatch(dashboardInterventions, /data-intervention-close-form/,
  "workers must not see the financial report form inside interventions");
assert.match(dashboardInterventions, /Raporto ODF te Objektet banesore – Faza 3/,
  "ODF intervention tasks must route workers to the residential buildings phase 3 project");
assert.match(dashboardInterventions, /Merr përsipër/,
  "the worker claim action label must remain available");
assert.match(dashboardInterventions, /Raporto punën dhe mbyll intervenimin/,
  "the worker completion action must remain available");
assert.match(dashboardInterventions, /data-priority-action/,
  "worker intervention cards must open the project-aware free-text completion flow");
assert.match(app, /interventionFinanceApproved/,
  "intervention finance totals must exclude reports awaiting approval");
assert.match(app, /Në shqyrtim/,
  "intervention finance rows awaiting approval must be visibly marked for review");
const interventionCompletion = section(app, "function showPriorityCompletionForm(taskId){", "function shell(");
assert.doesNotMatch(interventionCompletion, /priorityCompletionProject|project_subproject_id|target_project_id/,
  "workers must not choose the destination project or subproject when closing an intervention");
assert.match(priorityTaskApi, /const targetProjectId=String\(task\.target_project_id\|\|\"\"\)/,
  "intervention completion must use the project assigned by the director to the task");
assert.match(interventionCompletion, /placeholder="Shkruaj çfarë pune u krye\.\.\."/,
  "workers must describe intervention work in the single free-text report field");
assert.doesNotMatch(interventionCompletion, /priorityCompletionItems|positionOptions|interventionItemRow/,
  "intervention completion must not force manual catalogue-position selection");
assert.match(interventionCompletion, /items:\[\]/,
  "free-text intervention completion must leave contract-line extraction to the server");
assert.match(interventionCompletion, /action:"close"/,
  "intervention completion must use the server-side contract calculation and close action");
assert.doesNotMatch(interventionCompletion, /objektet banesore – faza 3|target_project_id|target_subproject_id/,
  "worker completion must not expose a project-specific default or selector");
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
assert.match(priorityApi, /updates=p\.role==="admin"\?\(allUpdates\|\|\[\]\):\(allUpdates\|\|\[\]\)\.filter\(update=>[\s\S]*?task\.claimed_by===update\.worker_id\)/,
  "workers may see only their own intervention updates and the current claimant's update, never prior workers' history");
assert.match(priorityApi, /p\.role==="admin"\?tasks\.map\(x=>x\.created_by\):\[\]/,
  "worker responses must not expose profile records for intervention creators");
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
assert.match(priorityApi, /reportIntel\.parse/,
  "intervention free text must be parsed server-side against the signed contract");
assert.match(priorityApi, /p_intelligence_items/,
  "intervention report classification must be stored atomically with the report");
assert.match(priorityApi, /evo_catalog_contract_mappings/,
  "intervention positions must be mapped through the project's active contract");
assert.match(priorityApi, /targetProjectId/,
  "intervention completion must validate the worker-selected destination project");
assert.match(priorityApi, /p_project_id:targetProject\.id/,
  "intervention work reports must be archived under the selected destination project");
const interventionIntelligenceMigration = read("supabase/migrations/20261206215138_evo_intervention_intelligence_20261206.sql");
assert.match(interventionIntelligenceMigration, /evo_work_report_intelligence_items/,
  "intervention free-text classification must be saved with the work report");
assert.match(interventionIntelligenceMigration, /evo_normalize_report_unit/,
  "intervention billing must validate against normalized contract units");
assert.doesNotMatch(interventionIntelligenceMigration, /2\.10::numeric/,
  "intervention billing must never fall back to a hardcoded FDB price");
assert.match(interventionIntelligenceMigration, /evo_sync_intervention_finance_from_row/,
  "intervention finance must be recalculated after admin resolution");
const interventionPriceGuard = read("supabase/migrations/20261206215502_evo_intervention_contract_price_guard_20261206.sql");
assert.match(interventionPriceGuard, /ci\.unit_price is not null/,
  "intervention work may only be billed when the signed contract has an exact price");
const interventionRoutingMigration = read("supabase/migrations/20261206194500_route_intervention_reports_to_selected_project.sql");
assert.match(interventionRoutingMigration, /where name = 'Intervenimet' and status = 'active'/,
  "the intervention ticket must remain under the dedicated Intervenimet project");
assert.match(interventionRoutingMigration, /execute replace\(v_definition, v_old, v_new\)/,
  "the existing atomic completion function must be safely updated without replacing unrelated logic");

const interventionExpensesApi = read("api/intervention-expenses.js");
assert.match(interventionExpensesApi, /auth\.getUser\(token\)/,
  "intervention expense API must validate the Supabase JWT");
assert.match(interventionExpensesApi, /profile\.role !== "admin"/,
  "intervention expense review and finance reads must remain admin-only");

const installationsApi = read("api/installations.js");
assert.match(installationsApi, /action==="delete_order"[\s\S]*?if\(!admin\)/,
  "only administrators may remove an installation from the active list");
assert.match(installationsApi, /deleted_at",null/,
  "deleted installations must be excluded from the API list returned to all accounts");
assert.match(app, /onclick="deleteInstall\(/,
  "the administrator installation card must expose a per-client delete action");
assert.match(app, /isAdmin&&item\.amount!=null/,
  "installation card amounts must be rendered only for administrators");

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


const closeoutPromiseMatch = closeoutWorker.match(/const \[([^\]]+)\]=await Promise\.all\(\[([\s\S]*?)\]\);/);
assert.ok(closeoutPromiseMatch, "closeout worker must declare its source queries in one Promise.all block");
assert.equal(closeoutPromiseMatch[1].split(",").length, (closeoutPromiseMatch[2].match(/\brows\(/g)||[]).length,
  "closeout worker Promise.all results must align one-to-one with their source variables");
assert.match(closeoutWorker, /evo_historical_work_imports[\s\S]*?evo_historical_work_import_lines/,
  "automatic project closeout must include posted historical PDF import lines");
assert.match(closeoutWorker, /evo_billing_entries[\s\S]*?source_module.*installation[\s\S]*?billing_status.*posted/,
  "automatic project closeout must use posted installation billing snapshots");
assert.ok(closeoutWorker.includes('key=cableType?"cable:"+cableType+"|"+unitKey:x.catalogItemId?"catalog:"+x.catalogItemId+"|"+unitKey:x.contractItemId?"contract:"+x.contractItemId+"|"+unitKey'),
  "closeout grouping must preserve unit boundaries for catalog and contract positions after keeping cable capacities distinct");
assert.ok(closeoutWorker.includes('cableType?"cable:"+cableType+"|"+unitKey:x.catalogItemId?'),
  "closeout grouping must keep ADSS/FLET fiber capacities separate even when they share one contractual cable-laying item");
assert.ok(closeoutWorker.includes('const noChargeEvidence=!materialItem&&/pa pages[eë]/.test(norm(x.description||""));'),
  "historical material explicitly marked pa pagesë must remain non-billable evidence in closeout snapshots");
assert.doesNotMatch(closeoutWorker, /Number\(install42\.unit_price\)\+Number\(install43\.unit_price\)/,
  "installation closeout must not recompute the old two-position €58.40 amount");
assert.match(closeoutWorker, /const contractId=p\.contract_id\|\|null;[\s\S]*?if\(!contractId\)throw new Error\("Projekti nuk ka kontratë të lidhur\."\)/,
  "closeout must require the project's own contract and must not fall back to the global default contract");
assert.match(closeoutWorker, /savedContractItem=ci\.find\(\(c:any\)=>c\.id===m\?\.contract_item_id\)[\s\S]*?r\.match=m\?\.is_extra\?null:\(resolved\?\.id\|\|null\)/,
  "saved closeout mappings must be validated against the project's contract items before being used");
assert.match(closeoutWorker, /r\.match=m\?\.is_extra\?null/,
  "an explicitly marked extra position must not be auto-mapped back to a contract item");
assert.match(closeoutWorker, /LOT4-[\s\S]*?position_no/,
  "legacy LOT4 intervention positions must map only to the matching numbered contract item");
assert.match(closeoutWorker, /testSignalEvidence[\s\S]*?isNonBillableEvidence:testSignalEvidence[\s\S]*?non_billable_reason/,
  "explicitly non-billable splitter tests must be preserved as operational evidence in the closeout snapshot");
assert.match(closeoutWorker, /isNonBillableEvidence/,
  "patch cables must remain visible as non-billable evidence, not financial extras");
assert.match(closeoutWorker, /included_in_cable_laying/,
  "kapse/fundore and anchoring accessories must remain included in cable position 32.0");
assert.match(closeoutWorker, /is_non_billable_evidence/,
  "closeout snapshots must preserve the non-billable evidence classification");

console.log("PASS project closeout worker regression guards (historical imports, installation snapshots, unit-safe grouping, accessories and non-billable patch cables).");

const closeoutMigration = read("supabase/migrations/20261122200000_project_closeout_historical_billing_sync.sql");
assert.match(closeoutMigration, /evo_closeout_billing_entries_dirty/,
  "billing entry changes must mark the project closeout snapshot dirty");
assert.match(closeoutMigration, /evo_closeout_historical_imports_dirty/,
  "historical import changes must mark the project closeout snapshot dirty");
assert.match(closeoutMigration, /evo_closeout_historical_import_lines_dirty/,
  "historical import line changes must mark the project closeout snapshot dirty");
assert.match(read("supabase/migrations/20261202205000_strengthen_project_closeout_contract_guard.sql"), /r\.status IN \('pending','review_required'\)/,
  "projects cannot close while an intervention expense report needs review");
assert.match(closeoutMigration, /s.status = 'ready'[\s\S]*?s.refreshed_revision = s.source_revision/,
  "projects cannot close until their current closeout snapshot is ready");
assert.match(closeoutMigration, /REVOKE ALL ON FUNCTION public\.evo_closeout_mark_billing_entry\(\) FROM PUBLIC, anon, authenticated/i,
  "closeout trigger functions must not be executable by anon or authenticated users");

console.log("PASS closeout migration regression guards (source invalidation, review blockers, readiness gate, restricted trigger functions).");
const strictCloseoutGuard = read("supabase/migrations/20261202205000_strengthen_project_closeout_contract_guard.sql");
assert.match(closeoutWorker, /unmatched=result\.filter\(\(r:any\)=>!r\.match&&!r\.isIncluded&&!r\.isNonBillableEvidence&&!r\.isMaterial\)/,
  "any unlinked closeout row, including a row marked extra, must keep the snapshot from ready status");
assert.doesNotMatch(closeoutWorker, /unmatched=result\.filter\(\(r:any\)=>!r\.match&&!r\.isIncluded&&!r\.isNonBillableEvidence&&!r\.isExtra\)/,
  "explicitly marked extra positions must not bypass the closeout readiness gate");
assert.match(strictCloseoutGuard, /s\.contract_id = OLD\.contract_id/,
  "project closure must require a closeout snapshot for the exact contract assigned to that project");
assert.match(strictCloseoutGuard, /snapshot->'summary'->>'unmatched'/,
  "project closure must reject snapshots containing unlinked/extra rows");
assert.match(strictCloseoutGuard, /snapshot->'summary'->>'unpriced_or_conflicting'/,
  "project closure must reject snapshots with missing or conflicting prices");
console.log("PASS strict project closeout guard (same project contract, no extras, no unresolved pricing).");
assert.match(closeoutWorker, /materialById=new Map\(materialCatalogRows\.filter\(\(x:any\)=>x\.category==="Materiali"\)/,
  "closeout must classify material rows using the official Materiali catalog, not free-text names");
assert.match(closeoutWorker, /is_material:!!r\.isMaterial,material_catalog_id:r\.materialCatalogId/,
  "closeout snapshot must retain material catalog identity separately from billable contract work");
console.log("PASS closeout material catalog regression guards (official material code/price and separate snapshot classification).");
assert.match(closeoutWorker, /db\.auth\.getUser\(bearer\)[\s\S]*?profile\?\.role==="admin"/,
  "on-demand closeout refresh must require an authenticated active administrator");
console.log("PASS project closure worker authorization guard (admin-only on-demand refresh).");
assert.match(app, /displayPositions=\[\{__section:"MATERIALI"\}[\s\S]*?__section:"PUNËT KONTRAKTUALE"/,
  "project positions must remain separated into material and contract-work sections while the project is open");
assert.match(app, /projectMaterialForm[\s\S]*?source_catalog_id:item\.id,contract_item_id:null,code:item\.code,name:item\.name,category:"Materiali"/,
  "project material entries must use the official material catalog and must not be added as contract work");
assert.match(app, /data-project-position-link-save[\s\S]*?contract_item_id:null,source_catalog_id:item\.id,code:item\.code,name:item\.name,unit:item\.unit,category:"Materiali"/,
  "an administrator must be able to explicitly link an unresolved project position to the official material catalog");
assert.match(closeoutWorker, /rows\("project_positions"[\s\S]*?Number\(last\?\.source_revision\|\|0\)!==rev/,
  "final project closure must recheck unresolved positions from the database");
console.log("PASS project-position linking and unresolved closeout blocker regression guards.");






const defaultContractMigration = read("supabase/migrations/20261122192845_evo_contract_default_future_projects_only_20261122.sql");
const defaultContractSetup = read("supabase/migrations/20261118203000_evo_global_default_contract.sql");
assert.match(defaultContractSetup, /before insert on public\.projects[\s\S]*?evo_apply_default_contract_to_project/,
  "new projects must automatically inherit the configured global default contract");
assert.match(app, /async function loadDefaultContractSettings\(\)/,
  "administrators must have a visible EVO control for the default contract");
assert.match(app, /db\.rpc\("evo_set_default_contract"/,
  "the EVO contract selector must persist the selected default through the protected RPC");
assert.match(app, /Projektet ekzistuese e ruajnë kontratën me të cilën janë krijuar/,
  "the project UI must explain that existing projects keep their assigned contract");
assert.doesNotMatch(defaultContractMigration, /update public\.projects/i,
  "changing the global default must not rewrite existing project contracts");
assert.match(defaultContractMigration, /applies_to','new_projects_only'/,
  "the contract-default RPC must explicitly report that it applies only to future projects");
console.log("PASS global contract-default regression guards (new-project auto-link, admin selector, immutable existing project contracts).");
const reportsRoute = section(app, 'else if(page==="reports"){', 'else if(page==="finances"){');
assert.match(reportsRoute, /shell\("Raportet e punës",admin\(\)\?"Historiku[\s\S]*?administratorin\."\s*:\s*"",admin\(\)\?/ ,
  "the reports page must keep its descriptive text administrator-only and pass admin actions as the third shell argument");
console.log("PASS reports-page syntax regression guard (shell description and admin/worker actions remain in one valid call).");

const vercelConfig = read("vercel.json");
assert.match(vercelConfig, /"key":\s*"Permissions-Policy"[\s\S]*?"value":\s*"camera=\(\), microphone=\(\), geolocation=\(\)"/,
  "EVO must permanently block browser geolocation");
console.log("PASS GPS removal guard (browser geolocation remains blocked).");


const interventionExpenseApiForIntelligence = read("api/intervention-expenses.js");
assert.match(interventionExpenseApiForIntelligence, /require\("\.\.\/lib\/evo-intelligence\.cjs"\)/,
  "intervention expense validation must reuse the shared EVO intelligence engine");
assert.match(interventionExpenseApiForIntelligence, /normalizeUnit\(unit\) !== normalizeUnit\(catalogUnit\)/,
  "intervention expense unit validation must use the shared unit normalizer");
console.log("PASS shared intelligence integration guards (daily reports and intervention expense reports).");


const gponApiForIntelligence = read("api/gpon/reports.js");
assert.match(gponApiForIntelligence, /require\("\.\.\/\.\.\/lib\/evo-intelligence\.cjs"\)/,
  "GPON reporting must reuse the shared EVO intelligence engine");
assert.match(gponApiForIntelligence, /normalizeUnit\(x\.unit\|\|selected\.unit\)/,
  "GPON selected-position validation must use shared unit normalization");
assert.match(gponApiForIntelligence, /normalizeText\(item\.position_name\)/,
  "GPON duplicate detection must use shared text normalization");
assert.match(gponApiForIntelligence, /normalizeUnit\(unit\)/,
  "GPON aggregation/export keys must use shared unit normalization");
console.log("PASS shared intelligence integration guards (daily, intervention and GPON modules).");

assert.ok(gponApiForIntelligence.includes(String.raw`sc\s*\/\s*upc`),
  "GPON technical canonicalization must preserve slash-delimited SC/UPC tokens");

assert.ok(closeoutWorker.includes('noChargeEvidence=!materialItem&&/pa pages[eë]/'),
  "server closeout snapshot must apply the same no-charge evidence rule");
console.log("PASS no-charge historical material classification guard (server closeout snapshot).");



const projectInterventionView = section(app, 'async function renderProjectInterventions(projectId,root){', 'async function openGponExpansion(projectId){');
assert.ok(projectInterventionView.includes('const linkedReportTaskIds=new Set(reportByTaskId.keys())'),
  "a project's completed intervention reports must bring their source task into that project's intervention register");
assert.ok(projectInterventionView.includes('return linkedReportTaskIds.has(task.id)'),
  "completed intervention tasks must appear under the project selected by the worker");
assert.ok(projectInterventionView.includes('isInterventionInbox&&report&&report.project_id!==projectId'),
  "completed interventions routed to a real project must not remain duplicated in the generic intervention inbox");
assert.match(priorityTaskApi, /const targetProjectId=String\(b\.target_project_id\|\|\"\"\)/,
  "the director must assign the destination project before workers complete an intervention");
assert.match(priorityTaskApi, /target_project_id:targetProject\.id,target_subproject_id:targetSubprojectId\|\|null/,
  "the director-assigned project and subproject must be saved on the intervention task");
console.log("PASS intervention-to-project linkage and sublocation inference regression guards.");


const dailyReportIntelligence = read("assets/evo-report-intelligence.js");
const dailyReportIntelligenceMigration = read("supabase/migrations/20261206211946_evo_daily_report_intelligence_20261206.sql");
const dailyReportIntelligenceConstraints = read("supabase/migrations/20261206212109_evo_daily_report_intelligence_constraints_20261206.sql");
const dailyReportUnitMigration = read("supabase/migrations/20261206213253_evo_report_unit_normalization_20261206.sql");
const dailyReportAssignmentMigration = read("supabase/migrations/20261220193000_evo_unassigned_report_review.sql");
const dailyReportManagementApi = read("api/workers/manage.js");
assert.match(reportApi, /reportIntelligence\.parse\(description,\s*mappedPositions,\s*priceByPosition\)/,
  "daily free-text reports must use the contract-aware shared intelligence parser");
const dailyReportForm = section(app, "async function formReport(){", "function formWorker(){");
assert.match(dailyReportForm, /items:\[\]/,
  "worker daily report submission must send free text without forcing catalogue line items");
assert.doesNotMatch(dailyReportForm, /ri-position|reportitems|parseEvoConstructionWork/,
  "worker report UI must not impose legacy position selectors or a second client parser");
assert.match(reportApi, /evo_work_report_intelligence_items/,
  "daily parsed lines must be persisted separately from billable work-report items");
assert.match(reportApi, /contract_item_code/,
  "daily intelligence must map descriptions to official contract item codes");
assert.match(reportApi, /parsedIntelligenceLines\.some\(line => line\.match_status !== "matched"\)/,
  "incomplete free-text classification must never publish a partial financial total");
assert.match(reportApi, /else projectId = "";/,
  "uncertain project inference must retain the report for administrator assignment instead of rejecting the worker submission");
assert.match(reportApi, /project_id: projectId \|\| null/,
  "daily reports without a confidently identified project must be persisted with a nullable project link");
assert.match(reportApi, /locationNeedsReview/,
  "uncertain project locations must remain pending for administrator correction");
assert.match(dailyReportManagementApi, /assign_work_report_project/,
  "the administrator API must support assigning and correcting report project and location");
assert.match(app, /assignWorkReportProject/,
  "the report archive must expose administrator project and location correction controls");
assert.match(app, /cache\.subprojects/,
  "administrator report correction must use the active project subproject catalogue");
assert.match(dailyReportAssignmentMigration, /alter column project_id drop not null/i,
  "the database must allow unassigned free-text reports to be retained for review");
assert.match(dailyReportAssignmentMigration, /Raporti nuk mund të miratohet pa projekt të caktuar/,
  "the database must prohibit approval until the report has a project");
assert.match(dailyReportAssignmentMigration, /lokacion\/nënprojekt të caktuar/,
  "the database must prohibit approval until required project locations are assigned");
assert.match(dailyReportIntelligence, /expectedContractCode/,
  "cable classification must resolve through official contract item codes, not guessed labels");
assert.match(dailyReportIntelligence, /return range\?"29\."\+range:null/,
  "duct pulling must map only when fibre range and operation are known");
assert.match(dailyReportIntelligence, /return range\?"30\."\+range:null/,
  "cable blowing must map only when fibre range and operation are known");
assert.match(dailyReportIntelligence, /return range\?"31\."\+range:null/,
  "ordinary cable laying must map only when fibre range and operation are known");
assert.match(dailyReportIntelligence, /const aerial=has\([\s\S]*?if\(aerial\)return "32\.0"/,
  "ADSS must map to aerial position 32.0 only when aerial/pole installation is explicitly stated");
assert.match(dailyReportIntelligence, /const duct=has\([\s\S]*?if\(duct&&pulled\)return range\?"29\."\+range:null/,
  "ADSS pulled through ducts must map to position 29.x, never the aerial or gallery position");
assert.match(dailyReportIntelligence, /const gallery=has\([\s\S]*?if\(gallery&&!duct\)return range\?"31\."\+range:null/,
  "ADSS indoor/gallery laying without duct pulling must map to position 31.x");
assert.match(dailyReportIntelligence, /ADSS without a stated installation method must be reviewed/,
  "ADSS without an explicit installation method must remain unresolved instead of being guessed");
assert.match(intelligenceTests, /contract_item_code/ ,
  "daily intelligence tests must exercise the real contract code mapping");
assert.match(dailyReportManagementApi, /evo_resolve_work_report_intelligence_item/,
  "ambiguous daily report lines must be resolved through the protected server-side transaction");
assert.match(app, /cache\.intelligenceItems/,
  "daily report intelligence lines must be visible in EVO report views");
assert.match(app, /resolveWorkReportIntelligenceItem/,
  "the director must be able to resolve an ambiguous line against the active contract");
assert.match(app, /reportUnitKey\(p\.unit\)===reportUnitKey\(line\.unit\)/,
  "manual resolution choices must be filtered to the report line's unit");
assert.match(app, /unresolved\.length/,
  "EVO must prevent approval while report intelligence lines remain unresolved");
assert.match(dailyReportIntelligenceMigration, /enable row level security/i,
  "parsed report line details must be protected by RLS");
assert.match(dailyReportIntelligenceMigration, /evo_block_unresolved_intelligence_before_approval/,
  "the database must block approval while any parsed line requires review");
assert.match(dailyReportIntelligenceMigration, /evo_resolve_work_report_intelligence_item/,
  "manual line resolution must be atomic and server-only");
assert.match(dailyReportIntelligenceMigration, /'intelligence_items'/,
  "monthly report archive must preserve parsed intelligence line history");
assert.match(dailyReportIntelligenceMigration, /evo_enrich_work_reports_archive_intelligence/,
  "monthly archive inserts must retain parsed intelligence lines before source reports are cleared");
assert.match(dailyReportIntelligenceConstraints, /material_never_billable/,
  "material lines must be constrained from carrying contract prices");
assert.match(dailyReportIntelligenceConstraints, /work_requires_price/,
  "billable work lines must always carry an exact contract price snapshot");
assert.match(dailyReportUnitMigration, /evo_normalize_report_unit/,
  "admin resolution must normalize every unit supported by the active contract");
assert.match(dailyReportUnitMigration, /unit = v_contract_item\.unit/,
  "resolved work entries must use the exact signed contract unit");
assert.match(reportApi, /line\.item_type === "material" \? null/,
  "recognised material lines must not retain contract price mappings");
assert.match(app, /legacyAudit/,
  "legacy reports with incomplete contract totals must be visibly flagged without backfilling them");
assert.ok(app.includes('$("topTitle").textContent="Projektet";'),
  "GPON shortcut must synchronize the header title with the canonical Projects route");
assert.ok(app.includes('$("nav").querySelectorAll("button[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page==="projects"));'),
  "GPON shortcut must synchronize desktop navigation active state");
assert.ok(app.includes('$("evoMobileNav")?.querySelectorAll("button[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page==="projects"));'),
  "GPON shortcut must synchronize mobile navigation active state");

const evoCss = read("assets/evo-one.css");
const evoHtml = read("index.html");
assert.match(evoHtml, /assets\/evo-one\.css\?v=20/,
  "EVO ONE stylesheet cache version must match the current visual layer");
assert.match(evoCss, /@media\s*\(max-width:1000px\)/,
  "EVO ONE must retain the responsive mobile layout breakpoint");
assert.match(evoCss, /prefers-reduced-motion:reduce/,
  "EVO ONE must respect reduced-motion accessibility settings");
assert.match(evoCss, /:focus-visible/,
  "EVO ONE interactive controls must expose keyboard focus");
assert.match(evoCss, /evo-greeting-person\{width:100%[\s\S]*?overflow-wrap:anywhere/,
  "long mobile dashboard headings must wrap inside the greeting card");
assert.match(evoCss, /padding-bottom:calc\(180px \+ env\(safe-area-inset-bottom\)\)/,
  "mobile content must reserve space below the fixed navigation dock");
let cssDepth = 0;
for (const token of evoCss) {
  if (token === "{") cssDepth++;
  if (token === "}") cssDepth--;
  assert.ok(cssDepth >= 0, "EVO ONE stylesheet must not close an unopened CSS block");
}
assert.equal(cssDepth, 0, "EVO ONE stylesheet must have balanced CSS blocks");

console.log("PASS daily report intelligence, EVO navigation and visual stylesheet guards.");


// Libri Ndërtimor replacement regression guards.
assert.doesNotMatch(app, /renderProjectKolaudim|exportProjectCollation/,
  "legacy Kolaudim financial renderer and project Excel exporter must be retired");
assert.doesNotMatch(app, /data-fin-tab="settlement"|financeSection\s*===\s*"settlement"/,
  "legacy settlement tab must not remain in finance navigation");
assert.match(app, /async function renderBuildingBook\(\)/,
  "the new Libri Ndërtimor generator must exist");
assert.match(app, /if\(page==="buildingbook"\)[\s\S]*?await renderBuildingBook\(\)/,
  "the Libri Ndërtimor page must be routed through admin-only navigation");
assert.match(app, /evoParseRealizedQuantity[\s\S]*?if\(qty<=0\)continue/,
  "zero and negative realized quantities must be excluded");
assert.match(app, /accept="\.docx"/,
  "the official Word template must be supplied as DOCX");
assert.match(app, /status:"completed"[\s\S]*?Të gjitha raportet dhe historiku u ruajtën/,
  "operational project closure must remain available without the retired export");
assert.match(index, /data-page="buildingbook"/,
  "the new admin module must be present in the navigation");

const libriParser = section(app, "function evoReadKolaudimRows", "function evoSetWordCellText");
assert.match(libriParser, /const key=category\+"::"\+String\(item\.code\)/,
  "the same position code must be allowed in different categories and checked within its own category");
const libriWord = section(app, "async function evoBuildLibriWord", "let evoLibriPreview=null;");
assert.match(libriWord, /tableTemplates=nodes\.filter\(n=>n\.localName==="tbl"\)/,
  "the official Word generator must preserve and select from every template table");
assert.match(libriWord, /const exact=templateInfo\.find\(t=>t\.code===code\)/,
  "the official Word generator must select the matching original position template when available");
assert.match(libriWord, /p2\[p2\.length-1\][\s\S]*?p5\[p5\.length-1\]/,
  "Word position and realized quantity must be written to the final merged cells of the original form");
assert.match(libriWord, /replace\(\/\\s\+\/g," "\)/,
  "Word template cell validation must normalize actual whitespace");
console.log("PASS official Word template and category-scoped duplicate guards.");

console.log("PASS Libri Ndërtimor migration guards.\n");

// Dashboard project-open regression guards: a selected project must survive
// navigation/cache refresh and the workspace must recover its mount point.
const projectOpen = section(app, "async function openProjectFromDashboard(projectId){", "window.openProjectFromDashboard=openProjectFromDashboard;");
assert.match(projectOpen, /let project=\(cache\.projects\|\|\[\]\)\.find\(p=>String\(p\.id\)===id\)/,
  "dashboard project open must resolve the selected project by stable ID");
assert.match(projectOpen, /if\(!project\)\{[\s\S]*?await refresh\(\)/,
  "dashboard project open must refresh source data when the selected project is missing from cache");
assert.match(projectOpen, /await go\("projects"\)/,
  "dashboard project open must navigate through the canonical projects route");
assert.match(projectOpen, /if\(!root\)\{[\s\S]*?id="projectWorkPanel"/,
  "dashboard project open must recover a missing project workspace mount");
assert.match(projectOpen, /await openProjectWork\(id\)/,
  "dashboard project open must pass the preserved project ID into the workspace renderer");
const projectWorkspace = section(app, "async function openProjectWork(projectId){", "async function reviewProjectTextReport");
assert.match(projectWorkspace, /if\(!root\)/,
  "project workspace renderer must report a missing mount instead of failing silently");
assert.match(projectWorkspace, /if\(!project\)/,
  "project workspace renderer must validate the selected project before loading related data");
assert.match(projectWorkspace, /projectSubprojectsError/,
  "project workspace renderer must surface subproject query failures inside its error boundary");
console.log("PASS dashboard project-open recovery regression guards.\n");



// Worker financial privacy regression guards.
assert.match(app, /admin\(\)\?db\.from\("evo_material_movements"\)[\s\S]*?Promise\.resolve\(\{data:\[\],error:null\}\)/,
  "project material movements and unit prices must be admin-only");
assert.match(interventionCompletion, /alert\("Raporti u ruajt dhe intervenimi u mbyll me sukses\."\)/,
  "worker completion confirmation must remain a plain success message without financial totals");
assert.doesNotMatch(interventionCompletion, /calculated_total|eur\(/i,
  "worker completion UI must not display contract totals");
assert.doesNotMatch(priorityApi, /closeResponse\.calculated_total|closeResponse\.finance_report_created/,
  "the intervention close API must not return internal financial totals or analysis metadata");
assert.match(dailyReports, /db\.from\("work_report_items"\)\.select\("report_id,position_id,quantity,unit,description"\)/,
  "worker project reports must use a price-free projection");
assert.match(dailyReports, /if\(admin\(\)\)root\.insertAdjacentHTML\("beforeend"/,
  "approved project value summary must be admin-only");

const pushSubscribeApi = read("api/push/subscribe.js");
assert.match(pushSubscribeApi, /insert\(subscriptionRow\)/,
  "push subscriptions must be created under the authenticated user's identity");
assert.match(pushSubscribeApi, /\.eq\("endpoint",sub\.endpoint\)\.eq\("user_id",data\.user\.id\)/,
  "an existing push endpoint may only be updated by the account that owns it");
assert.match(pushSubscribeApi, /if\(!updated\)return res\.status\(409\)/,
  "push endpoint ownership conflicts must be rejected instead of transferring subscriptions");
console.log("PASS push subscription ownership guards (no cross-account endpoint takeover).");

const pushReminderApi = read("api/push/send-reminders.js");
const vercelCron = JSON.parse(read("vercel.json"));
assert.match(pushReminderApi, /req\.headers\.authorization!=="Bearer "\+process\.env\.CRON_SECRET/,
  "push reminder endpoint must reject requests without the exact cron secret");
assert.match(pushReminderApi, /timeZone:"Europe\/Belgrade"/,
  "daily worker reminders must use Kosovo local time");
assert.match(pushReminderApi, /if\(!local\.startsWith\("18"\)&&!local\.startsWith\("19"\)\)/,
  "push reminder delivery must run only in the 18:00 window and its retry hour");
assert.match(pushReminderApi, /push_reminder_runs[\s\S]*?alreadySent:true/,
  "successful daily reminder runs must be idempotent");
assert.match(pushReminderApi, /push_reminder_deliveries[\s\S]*?deliveredIds/,
  "individual push deliveries must be deduplicated before retry");
assert.deepEqual(vercelCron.crons.filter(x => x.path === "/api/push/send-reminders").map(x => x.schedule), ["0 16 * * *", "0 17 * * *"],
  "UTC cron slots must cover 18:00 Europe/Belgrade in both winter and summer time");
console.log("PASS push reminder schedule and delivery guards (local-time window, cron secret, daily and per-device idempotency).");

const authApi = read("api/workers/manage.js");
assert.match(authApi, /body\.action==="login"[\s\S]*?signInWithPassword/,
  "the canonical login action must authenticate through Supabase password auth");
assert.match(authApi, /auth\.getUser\(token\)/,
  "authenticated API actions must validate the supplied bearer token server-side");
assert.match(authApi, /body\.action==="get_my_profile"[\s\S]*?profile\.is_active===false[\s\S]*?!\["admin","worker"\]\.includes\(profile\.role\)/,
  "profile bootstrap must reject inactive and unsupported account roles");
assert.ok(authApi.indexOf('if (!requireEvoOwner(userData.user.id, res)) return;') < authApi.indexOf('if(body.action==="list_workers")'),
  "worker administration must remain behind the verified EVO owner gate");
assert.match(app, /let authBootstrapped=false,queuedAuthEvent=false,queuedAuthSession=null/);
assert.match(app, /if\(token===activeStartupToken&&activeStartupPromise\)return activeStartupPromise/,
  "duplicate auth events for the same session must share one startup operation");
assert.match(app, /if\(session\?\.access_token!==s\.access_token\)return/,
  "stale profile responses must not overwrite a newer authenticated session");
assert.match(app, /evoWorkerCanOpenPage\(p\)/,
  "worker deep links and history navigation must be restricted by the central page allowlist");
console.log("PASS login/session bootstrap and role authorization regression guards.");


// Intervention expense approvals must use the contract snapshot saved at submission.
const interventionContractSnapshotGuard = read("supabase/migrations/20261221130000_evo_intervention_expense_contract_snapshot_guard.sql");
assert.match(interventionContractSnapshotGuard, /if v_report\.contract_id is null[\s\S]*?status = 'review_required'/,
  "legacy intervention expense reports without a saved contract must be held for manual review");
const interventionExpenseReviewFunction = section(interventionContractSnapshotGuard, "create or replace function public.evo_review_intervention_expense_report", "revoke all on function public.evo_review_intervention_expense_report");
assert.match(interventionExpenseReviewFunction, /m\.contract_id = v_report\.contract_id/,
  "intervention expense resolution must use the contract saved on the report");
assert.match(interventionExpenseReviewFunction, /ci\.contract_id = v_report\.contract_id/,
  "resolved contract items must belong to the report's saved contract");
assert.doesNotMatch(interventionExpenseReviewFunction, /v_project\.contract_id/,
  "intervention expense approval must never fall back to the project's current contract");
assert.match(interventionExpenseReviewFunction, /i\.contract_item_code_snapshot/,
  "billing must use the contract item code captured on the submitted report line");
assert.match(interventionExpenseReviewFunction, /i\.contract_description_snapshot/,
  "billing must use the description captured on the submitted report line");
assert.match(interventionContractSnapshotGuard, /on conflict \(source_module,source_record_id,source_line_key\) do nothing/i,
  "intervention expense billing must remain idempotent by report line");
console.log("PASS intervention expense contract-snapshot regression guards.");


// The worker expense form must be reachable only by the active intervention claimant.
assert.match(app, /!adminMode&&!closed&&task\.claimed_by===profile\.id\?priorityExpenseFormHtml\(task\.id\)/,
  "the assigned worker must be able to submit optional intervention expenses before closing the task");
assert.match(app, /function priorityExpenseFormHtml\(taskId\)[\s\S]*?data-intervention-expense-form=/,
  "the intervention expense form must remain wired to the expense submission handler");
assert.match(app, /if\(expenseForm&&root\.contains\(expenseForm\)\)[\s\S]*?interventionExpenseApi\(\{task_id:expenseForm\.dataset\.taskId,items\}\)/,
  "the worker expense form must submit to the server-side intervention expense API");
const expenseSubmitSql = interventionContractSnapshotGuard;
assert.match(expenseSubmitSql, /v_task\.claimed_by is distinct from p_worker_id/,
  "intervention expense submission must be restricted to the worker who claimed the task");
assert.match(expenseSubmitSql, /if not v_task\.is_active then\s+raise exception/,
  "intervention expenses must be submitted before the task is closed");
console.log("PASS intervention expense submission access and ownership regression guards.");


// Contract-specific included-accessory rules must never leak into a different contract.
assert.doesNotMatch(app, /a40660b1-d9f6-461a-b1a1-9b201d3d577a/,
  "the finance overview must not hardcode a contract-item UUID");
assert.match(app, /contract\?\.contract_code===\"TK-LOT4-FERIZAJ\"/,
  "the Telekom LOT4 accessory-inclusion rule must be explicitly scoped to its contract");
assert.match(app, /\.eq\(\"contract_id\",contract\.id\)\.eq\(\"item_code\",\"32\.0\"\)/,
  "the included accessory rate must be resolved within the selected contract");
assert.match(app, /hasTelekomAccessoryRule&&\//,
  "the GPON accessory exclusion must apply only when the selected contract confirms the rule");
assert.match(app, /if\(!hasTelekomAccessoryRule\)return false/,
  "material-evidence exclusions must not be reused for another contract without confirmation");
console.log("PASS contract-scoped accessory and material evidence rules.");


// Intervention expense price snapshots and totals must remain admin-only.
assert.match(interventionContractSnapshotGuard, /drop policy if exists evo_intervention_expense_reports_realtime_read[\s\S]*?create policy evo_intervention_expense_reports_admin_read[\s\S]*?using \(private\.is_admin\(\)\)/,
  "workers must not have direct row access to intervention expense totals");
assert.match(interventionContractSnapshotGuard, /drop policy if exists evo_intervention_expense_report_items_realtime_read[\s\S]*?create policy evo_intervention_expense_report_items_admin_read[\s\S]*?using \(private\.is_admin\(\)\)/,
  "workers must not have direct row access to intervention expense line prices");
console.log("PASS intervention expense price visibility regression guards.");


// Worker report access must not expose analysis or financial totals.
assert.match(interventionContractSnapshotGuard, /drop policy if exists evo_work_report_intelligence_items_read[\s\S]*?create policy evo_work_report_intelligence_items_admin_read[\s\S]*?using \(private\.is_admin\(\)\)/,
  "work report intelligence and analysis must be admin-only");
assert.match(interventionContractSnapshotGuard, /create or replace view public\.evo_admin_work_reports[\s\S]*?private\.evo_admin_list_work_reports\(\)/,
  "admin report totals must be served through the existing guarded admin view");
assert.match(interventionContractSnapshotGuard, /revoke select on table public\.work_reports from authenticated[\s\S]*?grant select \([\s\S]*?source_intervention_task_id\s*\) on table public\.work_reports to authenticated/i,
  "workers must receive only the safe work-report columns");
assert.match(app, /table===\"work_reports\"&&admin\(\)\?\"evo_admin_work_reports\":table/,
  "admin report cache must use the guarded view after base-table column restriction");
assert.match(app, /table===\"work_reports\"&&!admin\(\)\?\"id,worker_id,project_id,report_date,description,status,created_at,client_submission_id,source_intervention_task_id\"/,
  "worker report cache must request only non-financial columns");
assert.match(app, /admin\(\)\?rows\(\"evo_work_report_intelligence_items\"\):Promise\.resolve\(\[\]\)/,
  "workers must not load internal report analysis");
assert.match(app, /const workerRealtimeTables=\[/,
  "worker realtime subscriptions must use a separate safe table allowlist");
assert.match(app, /const tables=admin\(\)\?\[\.\.\.workerRealtimeTables,\.\.\.adminRealtimeTables\]:workerRealtimeTables/,
  "financial and analysis realtime tables must be admin-only");
assert.match(app, /const reportSource=admin\(\)\?\"evo_admin_work_reports\":\"work_reports\"/,
  "admin intervention report details must read from the guarded admin view");
console.log("PASS worker report price and analysis visibility guards.");

assert.match(interventionContractSnapshotGuard, /grant select \([\s\S]*?status,\s*created_at,\s*client_submission_id,\s*source_intervention_task_id\s*\) on table public\.work_reports to authenticated/i,
  "worker report grants must exclude calculated totals and internal review notes");
assert.match(app, /const reportSource=admin\(\)\?\"evo_admin_work_reports\":\"work_reports\"/,
  "admin project report details must use the guarded view for internal review notes");
console.log("PASS worker report notes and finance field isolation.");


// Worker-facing submit responses must not expose internal classification or prices.
assert.match(priorityApi, /const closeResponse=\{[\s\S]*?ok:true,closed:true,[\s\S]*?report_id:completion\.report_id,[\s\S]*?already_closed:!!completion\.duplicate_prevented/,
  "intervention close must return only a generic completion receipt to workers");
assert.doesNotMatch(priorityApi, /classification_status:intelligenceRows|intelligence_line_count:|billable_line_count:|calculated_total:completion\.calculated_total/,
  "intervention close response must not disclose analysis counts or totals");
assert.doesNotMatch(reportsApi, /classification_status\s*:|intelligence_lines\s*:|notifications_sent\s*:/,
  "daily report submission must not return internal classification details to workers");
assert.doesNotMatch(app, /result\.classification_status|EVO po analizon raportin/,
  "worker intervention UI must not expose internal report classification");
assert.match(app, /alert\("Raporti u ruajt dhe intervenimi u mbyll me sukses\."\)/,
  "worker intervention close must show only a generic success confirmation");
console.log("PASS worker-facing report response privacy guards.");


// Intervention project ownership stays with the director; workers submit one text field.
const interventionCloseAction = (priorityApi.split('if(action==="close"){')[1] || "").split('\n  }')[0] || "";
assert.match(priorityApi, /target_project_id:targetProject\.id,target_subproject_id:targetSubprojectId\|\|null/,
  "director-created interventions must persist the target project and subproject");
assert.match(priorityApi, /const targetProjectId=String\(task\.target_project_id\|\|""\)/,
  "worker completion must use the director-assigned project");
assert.doesNotMatch(interventionCloseAction, /b\.project_id|b\.project_subproject_id/,
  "worker completion must not accept project or subproject selection");
assert.match(priorityApi, /map\(\(\{target_project_id,target_subproject_id,\.\.\.task\}\)=>task\)/,
  "target project identifiers must be omitted from worker task-list responses");
assert.match(app, /name="target_project_id"/,
  "director task creation must include target project assignment");
assert.match(app, /name="target_subproject_id"/,
  "director task creation must include target subproject assignment");
assert.doesNotMatch(app, /priorityCompletionProject|priorityCompletionSubproject/,
  "worker completion modal must not contain project or subproject selectors");
assert.match(app, /priorityApi\(\{action:"close",task_id:taskId,completion_comment:comment,items:\[\]\}\)/,
  "worker completion must submit only the report text and task identity");
assert.match(app, /id="priorityCompletionComment"/,
  "worker completion must retain one report text field");
console.log("PASS director-owned intervention project assignment and one-field worker close flow.");


// Worker daily reports are server-side free text only; project selection stays administrative.
assert.match(reportsApi, /const isWorker = profile\.role === "worker"[\s\S]*?let projectId = isWorker \? "" : String\(body\.project_id \|\| ""\)[\s\S]*?let projectSubprojectId = isWorker \? "" : String\(body\.project_subproject_id \|\| ""\)[\s\S]*?const items = isWorker \? \[\] : body\.items/,
  "worker report API must ignore submitted project IDs, subprojects and structured positions");
assert.match(reportsApi, /if \(profile\.role !== "admin"\) return res\.status\(403\)\.json\(\{ error: "Kjo listë është vetëm për administratorin\." \}\)/,
  "project and position options endpoint must be admin-only");
assert.doesNotMatch(reportsApi, /classification_status\s*:|intelligence_lines\s*:|notifications_sent\s*:/,
  "worker report submission responses must not disclose analysis or notification internals");
console.log("PASS worker free-text-only report API and admin-only project selection.");

assert.doesNotMatch(app, /const workerRealtimeTables=\[[^\]]*evo_priority_tasks/,
  "worker realtime must not expose intervention target-project identifiers");
assert.match(app, /const workerRealtimeTables=\[[^\]]*evo_worker_report_status_feed[^\]]*evo_worker_priority_task_feed/,
  "workers must refresh through price-free report and intervention status feeds");
assert.doesNotMatch(app, /const adminRealtimeTables=\[[^\]]*evo_priority_tasks/,
  "direct task rows must not be used as a realtime payload for target-project identifiers");
assert.doesNotMatch(app, /const workerRealtimeTables=\[[^\]]*(work_reports|work_report_items|evo_priority_tasks)/,
  "workers must not subscribe directly to tables containing internal report or target-project fields");
assert.match(interventionContractSnapshotGuard, /create table if not exists public\.evo_worker_report_status_feed[\s\S]*?create table if not exists public\.evo_worker_priority_task_feed/,
  "safe realtime feed tables must exist for reports and intervention tasks");
assert.match(interventionContractSnapshotGuard, /create trigger evo_worker_report_status_feed_sync[\s\S]*?on public\.work_reports[\s\S]*?create trigger evo_worker_report_status_feed_item_touch[\s\S]*?on public\.work_report_items/,
  "report and report-item changes must refresh the safe worker report feed");
assert.match(interventionContractSnapshotGuard, /create trigger evo_worker_priority_task_feed_sync[\s\S]*?on public\.evo_priority_tasks/,
  "intervention task changes must refresh the safe worker task feed");
assert.match(interventionContractSnapshotGuard, /alter publication supabase_realtime add table public\.evo_worker_report_status_feed[\s\S]*?alter publication supabase_realtime add table public\.evo_worker_priority_task_feed/,
  "safe feed tables must be published for realtime refresh");
console.log("PASS intervention target project realtime boundary.");

const workerReportGrant = (interventionContractSnapshotGuard.match(/grant select \([\s\S]*?\) on table public\.work_reports to authenticated/i) || [""])[0];
assert.doesNotMatch(workerReportGrant, /calculated_total|review_note|reviewed_by|reviewed_at/,
  "worker base-table report grants must exclude financial totals and internal review metadata");
assert.match(interventionContractSnapshotGuard, /insert into public\.evo_worker_report_status_feed[\s\S]*?from public\.work_reports/,
  "existing worker report rows must seed the safe realtime feed");
assert.match(interventionContractSnapshotGuard, /insert into public\.evo_worker_priority_task_feed[\s\S]*?from public\.evo_priority_tasks/,
  "existing intervention tasks must seed the safe realtime feed");
console.log("PASS worker report column minimization and realtime feed backfill.");


// GPON: workers submit only free text; project/location, items, prices and review stay admin-side.
const gponReportsApi = read("api/gpon/reports.js");
const gponPageStart = app.indexOf("async function renderGponPage");
const gponWorkerFormStart = app.indexOf('if(!admin()){', gponPageStart);
const gponWorkerFormEnd = app.indexOf('}else{', gponWorkerFormStart);
const gponWorkerForm = app.slice(gponWorkerFormStart, gponWorkerFormEnd);
assert.match(gponReportsApi, /if\(!isAdmin\)\{[\s\S]*?select\("id,report_date,description,status,submitted_at"\)[\s\S]*?finalization:null,positions:\[\],subprojects:\[\]/,
  "GPON worker list must return only own safe report fields and no items, locations, positions or finalization");
assert.match(gponReportsApi, /const requestedProjectId=isAdmin\?String\(body\.project_id\|\|req\.query\?\.project_id\|\|""\):""/,
  "GPON workers must not choose the project through the API");
assert.match(gponReportsApi, /if\(!isAdmin\)\{[\s\S]*?project_subproject_id:null,report_date:reportDate,location:null,[\s\S]*?description,status:"submitted"/,
  "GPON worker submissions must be free text with server-assigned date and no worker-selected location");
assert.match(gponReportsApi, /if\(action==="assign_location"\)[\s\S]*?if\(!isAdmin\)/,
  "GPON location and subproject assignment must be admin-only");
assert.match(gponReportsApi, /if\(action==="add_item"\)[\s\S]*?if\(!isAdmin\)/,
  "GPON position creation must be admin-only");
assert.match(gponReportsApi, /contract_item_id:contractItemId,unit_price:unitPrice/,
  "GPON positions must snapshot the mapped contract item and its price");
assert.match(gponReportsApi, /stored\.contract_item_id\|\|stored\.unit_price==null/,
  "GPON approval must reject positions without a verified contract price");
assert.match(gponReportsApi, /approved_unit_price:Number\(stored\.unit_price\)/,
  "GPON approved price must come from the stored contract snapshot, not manual input");
assert.match(gponReportsApi, /approved_quantity\?\?x\.quantity\)>0&&\(!x\.contract_item_id\|\|x\.unit_price==null\)/,
  "GPON finalization must reject approved quantities without contract mapping and price");
assert.match(gponWorkerForm, /textarea name="description"/,
  "GPON worker form must contain one free-text report field");
assert.doesNotMatch(gponWorkerForm, /gponItemRows|gponAddItem|project_subproject_id|name="location"|name="report_date"/,
  "GPON worker form must not expose project, subproject, location, date or position selectors");
assert.match(app, /Raportet e mia[\s\S]*?r\.description/,
  "GPON workers may see only their own raw report and status");
assert.match(app, /data-gpon-assign-location/,
  "GPON admin must be able to assign the report location and subproject");
assert.match(app, /data-gpon-add-item/,
  "GPON admin must be able to add positions after reviewing worker text");
assert.doesNotMatch(app, /data-gpon-edit-price/,
  "GPON contract prices must be read-only in the admin report editor");
assert.match(app, /data-gpon-edit-approved/,
  "GPON approval must submit the actual approved-quantity inputs");
assert.match(interventionContractSnapshotGuard, /create table if not exists public\.evo_worker_gpon_report_feed[\s\S]*?create trigger evo_worker_gpon_report_feed_sync[\s\S]*?on public\.evo_gpon_reports[\s\S]*?create trigger evo_worker_gpon_report_feed_item_touch[\s\S]*?on public\.evo_gpon_report_items/,
  "GPON realtime must use a safe report status feed");
assert.match(interventionContractSnapshotGuard, /revoke all privileges on table public\.evo_gpon_reports from anon,authenticated[\s\S]*?revoke all privileges on table public\.evo_gpon_report_events from anon,authenticated[\s\S]*?revoke all privileges on table public\.evo_gpon_finalizations from anon,authenticated/,
  "GPON source reports, events and finalization must be API-only");
assert.match(app, /evo_worker_gpon_report_feed/,
  "worker realtime must subscribe to the safe GPON report feed");
console.log("PASS GPON worker privacy, admin review, contract pricing and safe realtime.");

assert.doesNotMatch(app, /const workerRealtimeTables=\[[^\]]*(evo_gpon_reports|evo_gpon_report_items)/,
  "workers must not subscribe directly to GPON source rows");
assert.doesNotMatch(app, /const adminRealtimeTables=\[[^\]]*evo_gpon_report_items/,
  "GPON source tables must refresh through the safe feed, not raw item payloads");
assert.match(interventionContractSnapshotGuard, /revoke all privileges on table public\.evo_gpon_reports from anon,authenticated[\s\S]*?revoke all privileges on table public\.evo_gpon_report_items from anon,authenticated[\s\S]*?revoke all privileges on table public\.evo_gpon_report_events from anon,authenticated[\s\S]*?revoke all privileges on table public\.evo_gpon_finalizations from anon,authenticated/,
  "GPON source and audit tables must be API-only for authenticated users");
console.log("PASS GPON source-table privilege and realtime boundaries.");


// Materials: preserve admin-only stock control and make price snapshots/creation atomic.
const materialManagement = app.slice(app.indexOf("async function renderMaterialManagement"), app.indexOf("// Bridge legacy inline HTML handlers", app.indexOf("async function renderMaterialManagement")));
assert.match(materialManagement, /if\(!admin\(\)\)\{v\.innerHTML=msg\("Nuk keni leje për këtë faqe\."/,
  "material inventory must remain admin-only");
assert.match(materialManagement, /db\.rpc\("evo_create_material_with_opening_stock"/,
  "material creation and opening stock must use one atomic RPC");
assert.doesNotMatch(materialManagement, /db\.from\("evo_materials"\)\.insert/,
  "material UI must not split material creation from opening stock");
assert.doesNotMatch(materialManagement, /unit_price:Number\(m\?\.unit_price\|\|0\)/,
  "material movement UI must not submit a caller-controlled price snapshot");
assert.match(materialManagement, /materialWorkerSelect\.disabled=inbound/,
  "stock receipt must not assign a worker");
assert.match(interventionContractSnapshotGuard, /new\.unit_price:=v_price/,
  "material movement price must always snapshot the catalog price");
assert.match(interventionContractSnapshotGuard, /revoke insert on table public\.evo_materials from authenticated[\s\S]*?revoke update on table public\.evo_materials from authenticated[\s\S]*?grant update \(unit_price,updated_at\) on table public\.evo_materials to authenticated/,
  "direct material creation and stock mutation must be restricted");
assert.match(interventionContractSnapshotGuard, /create or replace function public\.evo_create_material_with_opening_stock[\s\S]*?insert into public\.evo_material_movements[\s\S]*?return v_material_id/,
  "opening stock must be committed atomically with the material record");
assert.match(interventionContractSnapshotGuard, /if new\.project_id is not null[\s\S]*?if new\.worker_id is not null[\s\S]*?new\.unit_price:=v_price/,
  "material movement trigger must validate project/worker and overwrite submitted price");
console.log("PASS materials admin-only access, stock integrity and atomic opening stock.");


// Contract/catalog integrity: new financial paths must never fall back to legacy price tables.
assert.match(expenseSnapshotGuard, /v_task\.target_project_id is null or v_task\.target_project_id is distinct from p_project_id/,
  "intervention completion must enforce the director-assigned target project");
assert.match(expenseSnapshotGuard, /ci\.unit_price is distinct from nullif\(e\.line->>'unit_price_snapshot'/,
  "intervention intelligence snapshots must match the exact contract item price");
assert.match(expenseSnapshotGuard, /Pozicionet e raportit nuk përputhen me analizën e EVO/,
  "billable intervention positions must match the internal analysis lines");
assert.match(priorityTaskApi, /p_project_id:targetProject\.id/,
  "intervention completion must send the server-resolved director-assigned project");
assert.doesNotMatch(reportApi, /\.from\("work_position_prices"\)|\.from\("project_position_prices"\)/,
  "daily report finance must not use legacy price tables");
assert.doesNotMatch(priorityTaskApi, /\.from\("work_position_prices"\)|\.from\("project_position_prices"\)/,
  "intervention finance must not use legacy price tables");
assert.doesNotMatch(app, /\.from\("work_position_prices"\)|\.from\("project_position_prices"\)|\.from\("lot4_ferizaj_catalog"\)/,
  "worker/admin UI must not load legacy price tables or the legacy priced catalog directly");
console.log("PASS contract catalog integrity and director-assigned intervention project enforcement.");


// Contract switching: only fully mapped contracts can become the default for new projects.
assert.match(expenseSnapshotGuard, /v_item_count=0 or v_mapping_count<>v_item_count or v_mapped_item_count<>v_item_count/,
  "default contract switch must require a complete one-to-one catalog mapping");
assert.match(expenseSnapshotGuard, /applies_to','new_projects_only'/,
  "changing the default contract must not silently rewrite existing project history");
console.log("PASS contract default-switch mapping gate and historical project boundary.");
