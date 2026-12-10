"use strict";

const fs = require("node:fs");
const assert = require("node:assert/strict");
const app = fs.readFileSync("assets/app.js", "utf8");
const index = fs.readFileSync("index.html", "utf8");

function section(source, start, end) {
  const a = source.indexOf(start);
  assert.notEqual(a, -1, "missing section: " + start);
  const b = source.indexOf(end, a + start.length);
  assert.notEqual(b, -1, "missing section end: " + end);
  return source.slice(a, b);
}

assert.doesNotMatch(app, /renderProjectKolaudim|exportProjectCollation/,
  "legacy financial closeout and project Excel export must not remain in the active client bundle");
assert.doesNotMatch(app, /data-fin-tab="settlement"|financeSection\s*===\s*"settlement"/,
  "the retired settlement tab and route must not be reachable");
assert.match(app, /async function closeProject\(id\)[\s\S]*?status:"completed"[\s\S]*?Të gjitha raportet dhe historiku u ruajtën/,
  "project closure must remain available and preserve project history");
assert.match(app, /if\(page==="finances"\)\{\s*if\(!admin\(\)\)\{go\("dashboard"\);return\}/,
  "workers must remain blocked from the finance route");

const buildingBook = section(app, "async function renderBuildingBook()", "async function render(){");
assert.match(buildingBook, /if\(!admin\(\)\)/,
  "the Libri Ndërtimor module must be administrator-only");
assert.match(buildingBook, /accept=".docx"/,
  "the official Word template must be selected as a DOCX source");
assert.match(buildingBook, /accept=".xlsx,.xls"/,
  "the Kolaudim workbook must be selected as an Excel source");
assert.match(app, /function evoReadKolaudimRows\(workbook,XLSX\)/,
  "the module must have a dedicated Kolaudim workbook reader");
assert.match(app, /if\(qty<=0\)continue/,
  "zero and negative realized quantities must be omitted");
assert.match(app, /issues\.length\?'disabled'/,
  "ambiguous or unreadable rows must block Word export");
assert.match(app, /evoSetWordCellText\(r2\[0\],item\.description/,
  "the full description must be copied into the original template description field");
assert.match(app, /evoSetWordCellText\(r2\[2\],"Nr\. "\+item\.code/,
  "the original template must receive the source position number");
assert.match(app, /evoSetWordCellText\(r3\[0\],"Njësia matëse  "\+item\.unit/,
  "the source unit must be written into the original template");
assert.match(app, /evoSetWordCellText\(r5\[2\],String\(item\.quantity\)/,
  "the realized quantity must be written into the original template");
assert.match(app, /if\(sectionProps\)body\.appendChild\(sectionProps\)/,
  "the DOCX page and section properties must be preserved");
assert.match(app, /window\.JSZip/,
  "the DOCX package must be edited as a ZIP while retaining its original structure");
assert.match(index, /id="adminnav"[\s\S]*?data-page="buildingbook"/,
  "the new module must appear only inside administrator navigation");
assert.match(app, /const names=\{[\s\S]*?buildingbook:"Kolaudimi dhe Libri Ndërtimor"/,
  "the route must have a clear Albanian page title");

const dailyReports = section(app, "async function renderProjectDailyReports", "async function renderProjectInterventions");
assert.match(dailyReports, /is\("source_intervention_task_id",\s*null\)/,
  "ordinary daily reports must exclude intervention archive rows");
const interventionRegister = section(app, "async function renderProjectInterventions", "async function openGponExpansion");
assert.match(interventionRegister, /not\("source_intervention_task_id",\s*"is",\s*null\)/,
  "the intervention archive must include only reports linked to intervention tasks");
assert.match(interventionRegister, /admin\(\)\s*\?/,
  "financial values in intervention views must remain admin-only");
assert.match(app, /async function renderFinanceManagement\(\)\{\s*if\(!admin\(\)\)/,
  "finance management must retain its independent administrator-only guard");
assert.match(app, /else if\(page==="finances"\)\{\s*if\(!admin\(\)\)\{go\("dashboard"\);return\}/,
  "workers opening the finance route directly must be redirected");

const priorityApi = fs.readFileSync("api/priority-tasks.js", "utf8");
assert.match(priorityApi, /auth\.getUser\(token\)/,
  "priority task API must validate the Supabase JWT");
assert.match(priorityApi, /if\(p\.role!=="admin"\)/,
  "priority task creation must remain administrator-only");
assert.match(priorityApi, /if\(p\.role!=="worker"\)/,
  "priority task claim and completion must remain worker-only");

const closureMigration = fs.readFileSync("supabase/migrations/20261210213300_decouple_project_closure_from_legacy_kolaudim.sql", "utf8");
assert.match(closureMigration, /CREATE OR REPLACE FUNCTION public\\.evo_project_closeout_guard/,
  "project closure must retain its database guard");
assert.match(closureMigration, /evo_priority_tasks[\\s\\S]*?is_active = true/,
  "open interventions must continue to block project closure");
assert.match(closureMigration, /evo_installations[\\s\\S]*?available','claimed','in_progress/,
  "open installations must continue to block project closure");
assert.match(closureMigration, /work_reports[\\s\\S]*?status = 'pending'/,
  "pending daily reports must continue to block project closure");
assert.doesNotMatch(closureMigration, /evo_project_closeout_state|refreshed_revision|unpriced_or_conflicting/,
  "legacy financial closeout snapshot must no longer block operational project closure");

console.log("PASS EVO regression guards (legacy retirement, admin-only Libri Ndërtimor, source quantity validation, DOCX template preservation, worker/finance separation and intervention access).");
