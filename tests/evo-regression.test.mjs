import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../assets/app.js", import.meta.url), "utf8");

function section(start, end) {
  const from = app.indexOf(start);
  assert.notEqual(from, -1, `Missing source section: ${start}`);
  const to = app.indexOf(end, from + start.length);
  assert.notEqual(to, -1, `Missing end marker: ${end}`);
  return app.slice(from, to);
}

test("worker dashboard renders the shared interventions list", () => {
  const render = section("async function render(){", "\n\nlet gponExpansionRecords");
  assert.match(render, /if\(page==="dashboard"\)[\s\S]*?dashboardInterventionsHtml\(\)/);
  assert.match(app, /function dashboardInterventionsHtml\(\)/);
});

test("refresh loads intervention tasks before rendering the dashboard", () => {
  const refresh = section("async function refresh(){", "\n\nasync function interventionExpenseApi");
  assert.match(refresh, /priorityApi\(\{action:"list"\}\)/);
  assert.match(refresh, /cache\.priorityTasks=pd\.tasks\|\|\[\]/);
  assert.match(refresh, /render\(\)/);
});

test("workers are redirected away from the finance page", () => {
  const render = section("async function render(){", "\n\nlet gponExpansionRecords");
  assert.match(render, /else if\(page==="finances"\)\{\s*if\(!admin\(\)\)\{go\("dashboard"\);return\}/);
});

test("finance management has its own administrator-only guard", () => {
  const finance = section("async function renderFinanceManagement(){", "\n\nasync function ");
  assert.match(finance, /^async function renderFinanceManagement\(\)\{\s*if\(!admin\(\)\)/);
});

test("intervention list preserves worker claim and completion controls", () => {
  const interventions = section("function dashboardInterventionsHtml(){", "\nfunction priorityExpenseFormHtml");
  assert.match(interventions, /data-priority-claim/);
  assert.match(interventions, /data-intervention-close-form/);
  assert.match(interventions, /Merr përsipër/);
  assert.match(interventions, /Ruaj raportin dhe mbyll intervenimin/);
});
