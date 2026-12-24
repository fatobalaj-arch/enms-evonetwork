"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(root, "assets/app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const allow = app.match(/function evoWorkerCanOpenPage\(target\)\s*\{([\s\S]*?)\n\}/);
assert.ok(allow, "worker page authorization allowlist must exist");
for (const page of ["dashboard", "priorities", "installations", "reports", "annualleave"]) {
  assert.ok(allow[1].includes('"'+page+'"'), "worker must retain "+page);
}
assert.ok(allow[1].includes('"projects"'), "worker must see the active project registry");
for (const page of ["positions", "workers", "finances", "buildingbook", "materials", "terms", "guidelines", "core", "gpon"]) {
  assert.ok(!allow[1].includes('"'+page+'"'), "worker must not access "+page);
}
const projectTable = app.match(/function projectTable\(\)[\s\S]*?window\.deleteProjectFromAdmin/);
assert.ok(projectTable, "project table implementation must exist");
assert.match(projectTable[0], /p\.status!==\"archived\"/,
  "worker project list must be limited to non-archived projects");
assert.doesNotMatch(projectTable[0], /unit_price|contract_item_id|Çmimi|€/,
  "worker project list must not expose contract prices or financial values");
assert.match(html, /<button data-page="projects"><span>▣<\/span><span>Projektet<\/span><\/button>/,
  "worker mobile navigation must include the active project registry");

assert.match(html, /id="evoMobileNav"[^>]*>[\s\S]*?data-page="dashboard"[\s\S]*?data-page="installations"[\s\S]*?data-page="reports"[\s\S]*?data-page="priorities"[\s\S]*?id="evoMoreNav"/);
assert.match(html, /id="evo-worker-minimal-panel"/);


const workerDashboardStart = app.indexOf("function workerPremiumDashboardHtml(){");
const workerDashboardEnd = app.indexOf("\nasync function ensureEvoJsZip", workerDashboardStart);
assert.ok(workerDashboardStart >= 0 && workerDashboardEnd > workerDashboardStart,
  "the existing worker dashboard renderer must remain the single dashboard entry point");
const workerDashboard = app.slice(workerDashboardStart, workerDashboardEnd);
for (const section of ["Detyrat prioritare", "Instalimet e mia", "Raporti ditor", "Projektet aktive"]) {
  assert.ok(workerDashboard.includes(section), "the integrated worker dashboard must include " + section);
}
for (const page of ["priorities", "installations", "reports"]) {
  assert.ok(workerDashboard.includes("go(") && workerDashboard.includes(page), "the existing " + page + " route must be reused");
}
assert.equal((workerDashboard.match(/id="evo-worker-guidelines-title"/g) || []).length, 1,
  "the existing worker guidelines section must not be duplicated");
assert.ok(workerDashboard.includes("todayReports.length"), "daily report summary must use the worker's existing report feed");

const workerApi = fs.readFileSync(path.join(root, "api/workers/manage.js"), "utf8");
const termsEvidence = workerApi.match(/if\(body\.action===\"work_terms_evidence\"\)\s*\{([\s\S]*?)\n\s*\}/);
assert.ok(termsEvidence, "worker terms evidence route must exist");
assert.match(termsEvidence[1], /termsProfile\.role!==\"admin\"/);
assert.match(termsEvidence[1], /requireEvoOwner\(userData\.user\.id,\s*res\)/,
  "terms evidence must require the verified EVO owner, not only the admin role");


const dailyReportStart = app.indexOf("async function formReport(){");
const dailyReportEnd = app.indexOf("function formWorker(){", dailyReportStart);
assert.ok(dailyReportStart >= 0 && dailyReportEnd > dailyReportStart, "daily report form must remain available to workers");
const dailyReportForm = app.slice(dailyReportStart, dailyReportEnd);
assert.match(dailyReportForm, /<textarea[^>]+name="description"/,
  "worker daily report must expose one free-text description field");
assert.doesNotMatch(dailyReportForm, /<select|type="date"|name="project_id"|name="project_subproject_id"/,
  "worker daily report must not expose project, subproject, or date controls");
assert.match(dailyReportForm, /project_id:null,project_subproject_id:null,report_date:today/,
  "project and location inference plus work date must be handled without extra worker inputs");
assert.doesNotMatch(dailyReportForm, /EVO i analizon raportin|Nuk ke nevojë të zgjedhësh pozicione|Raportet e dërguara/,
  "internal processing explanations and report archive copy must not appear in the worker form");
const reportsRouteStart = app.indexOf('else if(page==="reports"){');
const reportsRouteEnd = app.indexOf("if(admin()){renderReportArchive();", reportsRouteStart);
assert.ok(reportsRouteStart >= 0 && reportsRouteEnd > reportsRouteStart, "daily reports route must remain available");
const reportsRoute = app.slice(reportsRouteStart, reportsRouteEnd);
assert.match(reportsRoute, /admin\(\)\?reportArchiveHtml\(\):""/,
  "only administrators may see the report archive on the daily reports page");

console.log("PASS EVO worker minimal panel access and navigation guard");
