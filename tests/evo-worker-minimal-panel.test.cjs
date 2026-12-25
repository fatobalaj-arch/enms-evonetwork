"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(root, "assets/app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const allow = app.match(/function evoWorkerCanOpenPage\(target\)\s*\{([\s\S]*?)\n\}/);
assert.ok(allow, "worker page authorization allowlist must exist");
for (const page of ["dashboard", "installations", "reports", "annualleave"]) {
  assert.ok(allow[1].includes('"'+page+'"'), "worker must retain "+page);
}
assert.ok(!allow[1].includes('"projects"'), "worker daily panel must not expose projects");
assert.ok(!allow[1].includes('"priorities"'), "worker daily panel must not expose priorities or interventions");
for (const page of ["positions", "workers", "finances", "buildingbook", "materials", "terms", "guidelines", "core", "gpon"]) {
  assert.ok(!allow[1].includes('"'+page+'"'), "worker must not access "+page);
}
const projectTable = app.match(/function projectTable\(\)[\s\S]*?window\.deleteProjectFromAdmin/);
assert.ok(projectTable, "project table implementation must exist");
assert.match(projectTable[0], /p\.status!==\"archived\"/,
  "worker project list must be limited to non-archived projects");
assert.doesNotMatch(projectTable[0], /unit_price|contract_item_id|Çmimi|€/,
  "worker project list must not expose contract prices or financial values");
assert.doesNotMatch(html, /<button[^>]*data-page="projects"|<button[^>]*data-page="priorities"/,
  "projects and interventions must be absent from all navigation layouts");

assert.match(html, /id="evoMobileNav"[^>]*>[\s\S]*?data-page="dashboard"[\s\S]*?data-page="installations"[\s\S]*?data-page="reports"[\s\S]*?id="evoMoreNav"/);
assert.match(html, /id="evo-worker-minimal-panel"/);

const reportApi = fs.readFileSync(path.join(root, "api/reports.js"), "utf8");
assert.match(reportApi, /const workLocation = isWorker \? String\(body\.work_location \|\| ""\)/,
  "worker report API must accept a bounded work location");
assert.match(reportApi, /if \(!projectId && !isWorker\)/,
  "worker daily reports must not infer or depend on a project");
assert.match(reportApi, /work_location: workLocation \|\| null/,
  "worker report location must be saved with the report for diary capture");
const diaryMigration = fs.readFileSync(path.join(root, "supabase/migrations/20261225211636_evo_daily_report_work_location_20261225.sql"), "utf8");
assert.match(diaryMigration, /add column if not exists work_location text/i);
assert.match(diaryMigration, /coalesce\(r\.work_location,''\)/,
  "construction diary capture must use the worker-supplied location");
assert.match(diaryMigration, /'location',v_location/,
  "the construction diary snapshot must preserve the report location");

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
assert.match(dailyReportForm, /<input[^>]+name="work_location"/,
  "worker daily report must allow an optional work location for the construction diary");
assert.match(dailyReportForm, /<textarea[^>]+name="description"/,
  "worker daily report must expose one free-text description field");
assert.doesNotMatch(dailyReportForm, /<select|type="date"|name="project_id"|name="project_subproject_id"/,
  "worker daily report must not expose project, subproject, or date controls");
assert.match(dailyReportForm, /project_id:null,project_subproject_id:null,report_date:today,work_location:String\(locationField\.value\|\|""\)\.trim\(\)/,
  "daily report must submit its optional location without requiring a project");
assert.doesNotMatch(dailyReportForm, /EVO i analizon raportin|Nuk ke nevojë të zgjedhësh pozicione|Raportet e dërguara/,
  "internal processing explanations and report archive copy must not appear in the worker form");
const reportsRouteStart = app.indexOf('else if(page==="reports"){');
const reportsRouteEnd = app.indexOf("if(admin()){renderReportArchive();", reportsRouteStart);
assert.ok(reportsRouteStart >= 0 && reportsRouteEnd > reportsRouteStart, "daily reports route must remain available");
const reportsRoute = app.slice(reportsRouteStart, reportsRouteEnd);
assert.match(reportsRoute, /admin\(\)\?reportArchiveHtml\(\):""/,
  "only administrators may see the report archive on the daily reports page");

console.log("PASS EVO worker minimal panel access and navigation guard");
