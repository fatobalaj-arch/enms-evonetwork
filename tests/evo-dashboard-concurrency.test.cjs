const assert = require("node:assert/strict");
const fs = require("node:fs");
const source = fs.readFileSync("assets/app.js", "utf8");
const start = source.indexOf("async function refresh(){");
const end = source.indexOf("\nasync function interventionExpenseApi", start);
assert.ok(start >= 0 && end > start, "refresh() must exist");
const refresh = source.slice(start, end);
assert.ok(refresh.includes("const operationalResultsPromise=Promise.allSettled(["), "operational APIs must start in a concurrent batch");
assert.ok(refresh.includes('priorityApi({action:"list"})') && refresh.includes('installationApi({action:"list"})'),
  "priority and installation list APIs must both be loaded");
assert.ok(!refresh.includes('await priorityApi({action:"list"})') || !refresh.includes('await installationApi({action:"list"})'),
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
assert.ok(financeLoadBlock.includes('db.from("evo_operating_expenses")'), "operating expenses must be included");
assert.ok(financeLoadBlock.includes('db.from("evo_worker_payroll")'), "payroll must be included");
assert.ok(financeLoadBlock.includes("payrollEnsurePromise"), "payroll preparation must be included");
assert.ok(!/evo_contract|contract|interventionExpenseApi|evo_project|evo_gpon/i.test(financeLoadBlock),
  "internal expenses and payroll must not depend on contracts, projects, or intervention billing");
assert.ok(finance.includes('data-fin-tab="overview"') && finance.includes('data-fin-tab="expenses"') && finance.includes('data-fin-tab="payroll"'),
  "finance navigation must expose overview, expenses, and payroll");
assert.ok(!/data-fin-tab="contracts"|data-fin-tab="payments"|data-fin-tab="interventions"/.test(finance),
  "contract and project billing tabs must not be exposed");
