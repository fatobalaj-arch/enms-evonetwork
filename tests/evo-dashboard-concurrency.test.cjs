const assert = require("node:assert/strict");
const fs = require("node:fs");
const source = fs.readFileSync("assets/app.js", "utf8");
const start = source.indexOf("async function refresh(){");
const end = source.indexOf("\nasync function interventionExpenseApi", start);
assert.ok(start >= 0 && end > start, "refresh() must exist");
const refresh = source.slice(start, end);
assert.match(refresh, /Promise\\.allSettled\\(\\[\\s*priorityApi\\(\\{action:"list"\\}\\),\\s*installationApi\\(\\{action:"list"\\}\\)\\s*\\]\\)/,
  "priority and installation list APIs must be started concurrently");
assert.doesNotMatch(refresh, /await priorityApi\\(\\{action:"list"\\}\\)[\\s\\S]{0,500}await installationApi\\(\\{action:"list"\\}\\)/,
  "priority and installation list APIs must not regress to sequential waits");
console.log("EVO dashboard concurrency regression checks passed.");

const financeStart = source.indexOf("async function renderFinanceManagement(){");
const financeEnd = source.indexOf("\nfunction financeSummary(){", financeStart);
assert.ok(financeStart >= 0 && financeEnd > financeStart, "finance renderer must exist");
const finance = source.slice(financeStart, financeEnd);
const financeLoadStart = finance.indexOf("const financeSettled=await Promise.allSettled([");
assert.ok(financeLoadStart >= 0, "finance reads must use a settled concurrent load");
const financeLoadEnd = finance.indexOf("]);", financeLoadStart);
assert.ok(financeLoadEnd > financeLoadStart, "finance concurrent load must close correctly");
const financeLoadBlock = finance.slice(financeLoadStart, financeLoadEnd);
assert.ok(financeLoadBlock.includes('db.from("evo_operating_expenses")'),
  "operating expenses must be included in the finance load");
assert.ok(financeLoadBlock.includes('db.from("evo_worker_payroll")'),
  "payroll must be included in the finance load");
assert.ok(financeLoadBlock.includes("payrollEnsurePromise"),
  "payroll preparation must be included in the concurrent finance load");
assert.doesNotMatch(financeLoadBlock, /evo_contract|contract|interventionExpenseApi|evo_project|evo_gpon/i,
  "internal expenses and payroll must not depend on contracts, projects, or intervention billing");
assert.match(finance, /data-fin-tab="overview"[\\s\\S]*data-fin-tab="expenses"[\\s\\S]*data-fin-tab="payroll"/,
  "finance navigation must expose only overview, expenses, and payroll");
assert.doesNotMatch(finance, /data-fin-tab="contracts"|data-fin-tab="payments"|data-fin-tab="interventions"/,
  "contract and project billing tabs must not be exposed in internal finance");
