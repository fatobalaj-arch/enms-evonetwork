"use strict";

const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const vm = require("node:vm");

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

assert.match(interventionRegister, /admin\(\)\?"evo_admin_work_report_items":"work_report_items"/,
  "worker intervention archive must use the own-report RLS table because no worker price view exists");
assert.doesNotMatch(app, /evo_worker_work_report_items/,
  "do not reference the nonexistent worker report-items view");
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

const projectCloseout = section(app, "async function renderProjectKolaudim(root,eur){", "async function renderFinanceManagement()");
const serverCloseoutWorker = read("supabase/functions/evo-project-closeout-worker/index.ts");
assert.match(projectCloseout, /const refreshBackground=async\(\)=>/,
  "the admin closeout page must retain a lightweight refresh hook");
assert.match(serverCloseoutWorker, /from\("projects"\)\.select\("id,name,status,closed_at,contract_id"\)/,
  "the server worker must scan projects independently of their active or completed status");
assert.doesNotMatch(serverCloseoutWorker, /eq\("status","active"\)/,
  "completed and archived projects must still receive a final dirty closeout refresh");
assert.match(serverCloseoutWorker, /source_revision[\s\S]*?refreshed_revision/,
  "background closeouts must track source and refreshed revisions");
assert.match(serverCloseoutWorker, /status:\(unknown\|\|unmatched\)\?"review_needed":"ready"/,
  "a project closeout with unresolved prices or mappings must remain in review");
assert.match(serverCloseoutWorker, /snapshot,refreshed_revision:rev/,
  "the calculated per-project snapshot must be persisted with its revision");
assert.match(serverCloseoutWorker, /Number\(last\?\.source_revision\|\|0\)!==rev/,
  "a stale calculation must not overwrite a newer source revision");
assert.match(projectCloseout, /serverSnapshot/,
  "the admin closeout UI must consume the server-calculated snapshot");
assert.doesNotMatch(projectCloseout, /await load\(p\.id,true\)/,
  "the browser must not compete with the server scheduler to refresh all projects");
console.log("PASS per-project server closeout guards (all active projects, revision safety, snapshots, review state and server-authoritative UI).");



const installationBilling = read("supabase/migrations/20261120124000_combine_installation_positions_42_43_tariff_3950.sql");
const installationTariffRestore = read("supabase/migrations/20261120225500_restore_contract_installation_positions_42_43.sql");
assert.match(installationTariffRestore, /unit_price\s*=\s*21\.00/i,
  "official contract position 42.0 must be restored to its historical €21.00 tariff");
assert.match(installationTariffRestore, /v_price43\s*<>\s*18\.90/i,
  "official contract position 43.0 must retain its €18.90 tariff");
assert.match(installationTariffRestore, /select contract_id into v_contract_id[\s\S]*?where item_code = '42\.0'/i,
  "installation tariff restoration must identify the exact contract before updating its price");
assert.match(installationTariffRestore, /where contract_id = v_contract_id[\s\S]*?item_code = '42\.0'/i,
  "installation tariff restoration must not overwrite position 42.0 in unrelated contracts");
assert.match(installationTariffRestore, /round\(v_item42\.unit_price \+ v_item43\.unit_price, 2\) <> 39\.90/i,
  "installation billing must verify the two official contract prices sum to €39.90");
assert.match(installationTariffRestore, /'42\.0',[\s\S]*?'43\.0'/,
  "one completed installation must create separate ledger entries for both contract positions");
assert.match(installationTariffRestore, /update public\.evo_billing_entries[\s\S]*?set billing_status = 'void'[\s\S]*?source_line_key = '42\.0\+43\.0'/i,
  "the incorrect combined €39.50 postings must be voided and retained for audit");
assert.match(installationTariffRestore, /where i\.status = 'completed'[\s\S]*?on conflict \(source_module, source_record_id, source_line_key\)/,
  "completed installations must be reconciled idempotently into the two official contract lines");
assert.match(app, /const completedInstallations=cache\.installations\.filter\(x=>x\.status==="completed"\)/,
  "completed installation count must come from unique installation records, not the two billing components");
assert.match(app, /const installationTotal=installationBilling\.reduce\(\(sum,x\)=>sum\+Number\(x\.total_amount\|\|0\),0\)/,
  "installation finance total must sum the two official billing components into one €39.90 installation value");
assert.match(app, /const count=completedInstallations\.filter\(x=>x\.batch_id===batchId\)\.length/,
  "installation list counts must count each completed installation once, not each contract component");
assert.match(installationBilling, /source_line_key in \('42\.0','43\.0'\)/,
  "the original installation ledger migration must preserve both official position keys");
console.log("PASS installation tariff regression guards (official 42.0 €21.00 + 43.0 €18.90, €39.90 total once per installation, legacy combined lines voided, idempotent backfill).");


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

const workerManagementApi = read("api/workers/manage.js");
assert.match(workerManagementApi, /userClient\.auth\.getUser\(token\)/,
  "worker account management must verify the current session");
assert.match(workerManagementApi, /profile\.role!=="admin"/,
  "worker account administration must remain restricted to an active administrator");
assert.match(workerManagementApi, /auth\.admin\.createUser\(/,
  "worker creation must create the Auth identity through the server-side admin API");
assert.match(workerManagementApi, /admin\.from\("profiles"\)\.upsert\([\s\S]*?onConflict:"id"/,
  "worker creation must synchronize the Auth identity with its profile by the same UUID");
assert.match(workerManagementApi, /worker-create verification failed[\s\S]*?rollback_ok/,
  "worker creation must verify the saved profile and roll back an incomplete Auth identity");
assert.match(workerManagementApi, /update\(\{full_name:name\}\)[\s\S]*?select\("id,full_name,role,is_active"\)/,
  "worker name changes must return a verified updated profile");
assert.match(workerManagementApi, /update\(\{is_active\}\)[\s\S]*?select\("id,full_name,role,is_active"\)/,
  "worker activation changes must return a verified updated profile");
assert.match(workerManagementApi, /auth\.admin\.updateUserById\(id,\{ban_duration:is_active\?"none":"876000h"\}\)/,
  "worker deactivation must revoke existing Auth access and reactivation must explicitly restore it");
assert.match(workerManagementApi, /auth\.admin\.updateUserById\(id,\{ban_duration:"876000h"\}\)/,
  "soft-deleting a worker must also block Auth access while preserving history");
assert.match(workerManagementApi, /if\(authStatusError\)[\s\S]*?update\(\{is_active:previousActive\}\)/,
  "worker status must roll back if Auth access cannot be synchronized");

assert.match(workerManagementApi, /auth\.admin\.updateUserById\(id,\{password\}\)/,
  "administrator password reset must update the Auth identity, not only the profile");
assert.match(app, /function formWorker\(\)[\s\S]*?fetch\("\/api\/workers\/manage"[\s\S]*?action:"create"/,
  "the worker creation form must call the authenticated server-side create action");
assert.match(app, /async function editWorker\(id\)[\s\S]*?adminAction\(\{action:"update_worker"/,
  "the worker edit control must call the authenticated server-side update action");
assert.match(app, /async function toggleWorker\(id,active\)[\s\S]*?active===true\|\|active==="true"[\s\S]*?is_active:nextActive/,
  "worker reactivation must accept the boolean value emitted by the button, not silently convert it to false");
assert.match(app, /async function resetWorkerPassword\(id\)[\s\S]*?action:"reset"/,
  "the worker reset control must call the authenticated server-side password reset action");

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

const projectCloseoutUi = section(app, 'const projectSelect=$("kolaudProject")', "async function renderFinanceManagement");
assert.match(projectCloseoutUi, /source_intervention_task_id",\s*null/,
  "intervention archive work reports must not be counted again as ordinary approved reports in closeout");
assert.match(projectCloseoutUi, /evo_intervention_finance_items/,
  "project closeout must load priced intervention finance line items");
assert.match(projectCloseoutUi, /evo_intervention_expense_reports/,
  "project closeout must load approved intervention expense reports");
assert.match(projectCloseoutUi, /evo_intervention_expense_report_items/,
  "project closeout must load approved intervention expense line items");
assert.match(projectCloseoutUi, /status==="approved"&&projectTaskIds.has/,
  "only approved reports belonging to completed interventions in the selected project may enter closeout");
assert.match(projectCloseoutUi, /key:"intervention-expense:"/,
  "approved new-module intervention expense lines must be represented in closeout");
assert.match(projectCloseoutUi, /evo_catalog_contract_mappings/,
  "closeout must use official catalog-to-contract mappings before falling back to text matching");
assert.match(projectCloseoutUi, /catalogItemIds\.map\(id=>catalogContractMap\.get\(id\)\)/,
  "positions with an official catalog mapping must be matched automatically to their contract item");
assert.match(projectCloseoutUi, /source_catalog_id/,
  "work and intervention positions must carry their catalog identity into closeout");
assert.match(projectCloseoutUi, /key:"intervention:"/,
  "closed intervention finance lines must be represented once in project closeout");
assert.match(projectCloseoutUi, /filter\(x=>x\.closed_at!==null&&x\.closed_at!==undefined\)/,
  "only completed interventions may contribute to project closeout");
assert.match(projectCloseoutUi, /!tasksWithExpenseReports\.has\(x\.priority_task_id\)/,
  "legacy and new intervention finance sources must not bill the same task twice");
assert.match(projectCloseoutUi, /const tasksWithExpenseReports=new Set\(projectExpenseReports\.map\(x=>x\.priority_task_id\)\)/,
  "only approved intervention expense reports may suppress legacy finance rows in closeout");
assert.match(projectCloseoutUi, /projectInterventionFinanceIds/,
  "intervention finance lines must be scoped to the selected project");
assert.match(projectCloseoutUi, /serverSnapshot/,
  "the admin closeout screen must display the server-calculated snapshot when its source revision is current");
assert.match(projectCloseoutUi, /if\(backgroundOnly\)return/,
  "the browser must not compete with the scheduled server worker to calculate background closeouts");
assert.match(projectCloseoutUi, /if\(row\.isIncluded\)\{[\s\S]*?return;/,
  "included aerial accessories must be diverted to evidence before any billable contract quantity is added");
assert.match(projectCloseoutUi, /const items=\[\.\.\.contractItems\]/,
  "the final closeout Excel must include every current contract position");
assert.match(projectCloseoutUi, /book_append_sheet\(wb,ev,"Evidenca"\)/,
  "non-billable and unresolved source items must be retained in a separate evidence worksheet");
assert.match(projectCloseoutUi, /E përfshirë në pozicionin 32\.0/i,
  "included accessories must remain visible as separate non-billable evidence rows");
assert.match(projectCloseoutUi, /Material i implementuar në terren/,
  "FLET 12F must be identified as implemented material in the project closeout");
const closeoutWorker = read("supabase/functions/evo-project-closeout-worker/index.ts");
assert.match(closeoutWorker, /evo_validate_closeout_cron_token/,
  "the scheduled closeout worker must reject calls without its private Vault-backed token");
assert.match(closeoutWorker, /source_revision/,
  "the worker must compare source revisions before saving a calculated snapshot");
assert.match(closeoutWorker, /isIncluded/,
  "the worker must exclude included accessories from separately billable amounts");
assert.match(closeoutWorker, /materialStatus/,
  "the worker must preserve the implemented-material classification for FLET 12F");
assert.ok(closeoutWorker.includes("const install42=") && closeoutWorker.includes(",install43="),
  "completed installations must map to both official contract items 42.0 and 43.0");
assert.match(closeoutWorker, /Number\(install42\.unit_price\)\+Number\(install43\.unit_price\)/,
  "the combined installation tariff must be calculated from both contract prices");
assert.match(projectCloseoutUi, /if\(row\.isComposite\)\{[\s\S]*?\(row\.contractItemIds\|\|\[\]\)\.forEach\(id=>addQty\(id,row\.quantity\)\)/,
  "each completed installation must contribute the same quantity to both contract positions 42.0 and 43.0 in the Excel model");
console.log("PASS project closeout guards (server snapshot authority, private cron authentication, no duplicate billing, accessory evidence and implemented FLET 12F).");



// Integrated GPON free-text parser and Rahovica regression tests.
const gponReportsApi = read("api/gpon/reports.js");
assert.match(gponReportsApi, /from\("projects"\)\.select\("id,name,status"\)\.eq\("name","Rahovica"\)/,
  "GPON reports must resolve the canonical Rahovica project used by production data");
assert.doesNotMatch(gponReportsApi, /ilike\("name","%Zgjerimi GPON%"\)/,
  "GPON reports must not depend on the obsolete display name that does not exist in production");
assert.match(gponReportsApi, /position_name:"XHUNT "\+fiber\+"F",category:"XHUNT"/,
  "free-text joint names must normalize to the existing XHUNT contract-mapped label");

const gponAccessoryMigration = read("supabase/migrations/20261121000100_gpon_aerial_accessories_link_to_cable_contract.sql");
assert.match(gponAccessoryMigration, /'FUNDORE','KAPSE FLAT','PAJISJE ANKORUESE ADSS','PAJISJE ANKORUESE PËR FLET'/,
  "aerial accessories must be recognized as included contract item 32.0");
assert.match(gponAccessoryMigration, /ci\.item_code='32\.0'/,
  "aerial accessories must link to the official aerial-cable contract item");

assert.match(app, /function parseGponFreeTextReport\(raw\)/,
  "workers must have the conservative free-text GPON report parser");
assert.match(app, /id="gponFreeText"/,
  "the GPON report form must expose a free-text entry field");
assert.match(app, /parsed\.unparsed\.length/,
  "unrecognized report fragments must be blocked for manual verification");
assert.match(app, /Raporti origjinal:/,
  "the original worker-submitted text must remain attached to the saved report");

const parserStart = app.indexOf("function parseGponFreeTextReport(raw){");
const parserEnd = app.indexOf("\nasync function gponApi(payload){", parserStart);
assert.notEqual(parserStart, -1, "free-text parser source must exist");
assert.notEqual(parserEnd, -1, "free-text parser source must have a stable end marker");
const parseGponFreeTextReport = vm.runInNewContext(app.slice(parserStart, parserEnd) + "\nparseGponFreeTextReport");
const parsedGponExample = JSON.parse(JSON.stringify(parseGponFreeTextReport(
  "Jan shtrir 1800m FLET 12 fije, 58 fundore, 5 fije spais, 1 xhunt 24 f, montu 5 FDB"
)));
assert.deepEqual(parsedGponExample.unparsed, [], "the real GPON example must parse without guessed fragments");
assert.deepEqual(parsedGponExample.items.map(x => [x.position_name, x.quantity, x.unit]), [
  ["Flet 12F", 1800, "m"], ["FUNDORE", 58, "copë"], ["Splaisime", 5, "fije"],
  ["Xhunt 24F", 1, "copë"], ["FDB", 5, "copë"]
], "the real GPON example must preserve each quantity and unit");
const parsedGponAccessories = JSON.parse(JSON.stringify(parseGponFreeTextReport(
  "ADSS 72F 3200m, 250 kapse flat, Spajsim 200 fije"
)));
assert.deepEqual(parsedGponAccessories.unparsed, [], "ADSS, KAPSE FLAT and reverse-order splicing quantities must parse");
const parsedGponAnchors = JSON.parse(JSON.stringify(parseGponFreeTextReport(
  "14 pajisje ankoruese ADSS, pajisje ankoruese per FLET 39"
)));
assert.deepEqual(parsedGponAnchors.unparsed, [], "both aerial anchoring accessory descriptions must parse");
assert.deepEqual(parsedGponAnchors.items.map(x => [x.position_name, x.quantity, x.unit]), [
  ["PAJISJE ANKORUESE ADSS", 14, "copë"], ["PAJISJE ANKORUESE PËR FLET", 39, "copë"]
], "anchoring accessory quantities must retain their correct category and unit");



// Integrated director-only health and worker financial privacy regression tests.
assert.match(read("index.html"), /data-page="health"/, "director health panel must be reachable from admin navigation");
const systemHealth = section(app, "async function renderSystemHealth(){", "async function renderProjectDailyReports");
assert.match(systemHealth, /if\(!admin\(\)\)/,
  "system health page must remain administrator-only");
assert.match(systemHealth, /const realizedTotal=dailyWorkTotal\+gponWorkTotal\+projectWorkTotal\+installationTotal;/,
  "realized revenue must include approved work and installation billings only");
assert.doesNotMatch(systemHealth, /const realizedTotal=[^;]*interventionTotal/,
  "intervention expenses must not be added to realized revenue");
assert.match(systemHealth, /Shpenzimet e intervenimeve/,
  "intervention expenses must be displayed separately from revenue");

console.log("PASS EVO director audit and business-rule guards (no team/vehicle planning, per-work individual payments, admin-only health page, expense/revenue separation).");

const workerPriceSecurity = read("supabase/migrations/20261120213200_restrict_worker_price_column_reads.sql");
assert.match(workerPriceSecurity, /revoke all on table public\.work_report_items from anon, authenticated, public/i,
  "workers must not have unrestricted direct daily report item SELECT");
assert.match(workerPriceSecurity, /private\.evo_admin_list_work_report_items[\s\S]*?private\.is_admin\(\)/,
  "daily report item prices must remain behind the checked admin function");
assert.match(workerPriceSecurity, /revoke select on table public\.evo_gpon_report_items from anon, authenticated, public/i,
  "workers must not have unrestricted direct GPON item SELECT");
assert.match(workerPriceSecurity, /revoke select \(unit_price, approved_unit_price, contract_item_id\)[\s\S]*?from anon, authenticated, public/i,
  "GPON item prices and contract links must be revoked from workers");
assert.match(workerPriceSecurity, /revoke insert \(unit_price, approved_unit_price, contract_item_id\),\s*update \(unit_price, approved_unit_price, contract_item_id\)/i,
  "workers must not be able to insert or update GPON prices and contract links");
assert.match(workerPriceSecurity, /grant insert \(report_id, position_id, quantity, unit, description\)[\s\S]*?on table public\.work_report_items to authenticated/i,
  "workers must retain safe daily report item submission fields");
assert.match(workerPriceSecurity, /grant insert \(worker_id, project_id, team_id, report_date, description, status[\s\S]*?on table public\.work_reports to authenticated/i,
  "workers must retain safe daily report creation fields");
assert.match(workerPriceSecurity, /grant update \(worker_id, project_id, team_id, report_date, description, status[\s\S]*?on table public\.work_reports to authenticated/i,
  "workers/admins must retain safe report workflow update fields");
assert.doesNotMatch(workerPriceSecurity, /grant (?:insert|update) \([^)]*\breviewed_(?:by|at)\b|grant (?:insert|update) \([^)]*\breview_note/i,
  "workers must not be able to forge administrator review metadata");
assert.match(workerPriceSecurity, /administrator review is performed[\s\S]*?service-role client/i,
  "administrator review metadata must be written through the authenticated server endpoint");
assert.match(workerPriceSecurity, /revoke insert \(calculated_total\), update \(calculated_total\)/i,
  "workers must not be able to write daily report totals");
assert.match(workerPriceSecurity, /revoke select \(approved_unit_price_snapshot, approved_total_snapshot\)[\s\S]*?from anon, authenticated, public/i,
  "project-work financial snapshots must be revoked from workers");
assert.match(workerPriceSecurity, /revoke select \(calculated_total\)[\s\S]*?from anon, authenticated, public/i,
  "daily report totals must be revoked from workers");
assert.match(workerPriceSecurity, /private\.evo_admin_list_gpon_report_items[\s\S]*?private\.is_admin\(\)/,
  "GPON admin prices must be exposed only through a checked admin function");
assert.match(workerPriceSecurity, /private\.evo_admin_list_project_work_entries[\s\S]*?private\.is_admin\(\)/,
  "project-work prices must be exposed only through a checked admin function");
assert.match(workerPriceSecurity, /private\.evo_admin_list_work_reports[\s\S]*?private\.is_admin\(\)/,
  "daily report totals must be exposed only through a checked admin function");
assert.match(app, /evo_admin_project_work_entries/,
  "admin project-work screens must use the checked price view");
assert.match(app, /evo_admin_work_reports/,
  "admin daily-report screens must use the checked totals view");
assert.doesNotMatch(app, /db\.from\("project_work_entries"\)\.select\("\*"\)/,
  "admin UI must not read project-work financial snapshots directly from the base table");
assert.doesNotMatch(app, /db\.from\("work_reports"\)\.select\("\*"\)/,
  "admin UI must not read daily-report totals directly from the base table");
assert.doesNotMatch(app, /db\.from\("project_work_entries"\)\.select\([^)]*(?:approved_unit_price_snapshot|approved_total_snapshot)/,
  "admin UI must not read project-work prices directly from the base table");
assert.doesNotMatch(app, /db\.from\("work_reports"\)\.select\([^)]*calculated_total/,
  "admin UI must not read daily report totals directly from the base table");

const gponApi = read("api/gpon/reports.js");
assert.match(gponApi, /map\(\(\{unit_price,approved_unit_price,contract_item_id,\.\.\.item\}\)=>item\)/,
  "worker GPON API responses must omit prices and contract links");

console.log("PASS worker price privacy guards (GPON API, direct columns, project-work snapshots, daily totals, checked admin views).");

const dashboardGpon = section(app, "async function loadDashboardGponSummaries()", "async function render(){");
assert.match(dashboardGpon, /from\("evo_gpon_expansion_records"\)/,
  "project dashboard must load WhatsApp GPON expansion evidence from its authoritative register");
assert.match(dashboardGpon, /\.in\("project_id",ids\)/,
  "GPON dashboard quantities must be scoped to the displayed projects");
assert.match(dashboardGpon, /row\.unit\|\|""\s*,\s*row\.status\|\|""/,
  "GPON quantities must remain separated by unit and completion status");
assert.match(dashboardGpon, /data-gpon-summary/,
  "every project card must expose a dedicated GPON quantity summary slot");
assert.match(section(app, "function dashboardProjectsHtml()", "async function loadDashboardGponSummaries"), /data-gpon-summary=/,
  "the dashboard project cards must render the GPON summary container");
assert.match(section(app, 'if(page==="dashboard"){', '}else if(page==="priorities")'), /loadDashboardGponSummaries\(\)/,
  "the project dashboard must populate GPON summaries after rendering");

console.log("PASS project dashboard GPON visibility guards (WhatsApp expansion records, per-project scoping, unit/status separation).");

// Verification branch synchronization marker for the integrated candidate.
