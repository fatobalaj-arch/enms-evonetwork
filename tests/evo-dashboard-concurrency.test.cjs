const assert = require("node:assert/strict");
const fs = require("node:fs");
const source = fs.readFileSync("assets/app.js", "utf8");
const start = source.indexOf("async function refresh(){");
const end = source.indexOf("\nasync function interventionExpenseApi", start);
assert.ok(start >= 0 && end > start, "refresh() must exist");
const refresh = source.slice(start, end);
assert.match(refresh, /Promise\.allSettled\(\[\s*priorityApi\(\{action:"list"\}\),\s*installationApi\(\{action:"list"\}\)\s*\]\)/,
  "priority and installation list APIs must be started concurrently");
assert.doesNotMatch(refresh, /await priorityApi\(\{action:"list"\}\)[\s\S]{0,500}await installationApi\(\{action:"list"\}\)/,
  "priority and installation list APIs must not regress to sequential waits");
console.log("EVO dashboard concurrency regression checks passed.");

const financeStart = source.indexOf("async function renderFinanceManagement(){");
const financeEnd = source.indexOf("\nfunction financeSummary(){", financeStart);
assert.ok(financeStart >= 0 && financeEnd > financeStart, "finance renderer must exist");
const finance = source.slice(financeStart, financeEnd);
assert.match(finance, /const financeSettled=await Promise\.allSettled\(\[[\s\S]*interventionExpenseApi\(\{action:"list"\}\)[\s\S]*payrollEnsurePromise[\s\S]*\]\)/,
  "independent finance reads, intervention expense API, and payroll ensure must be awaited together");
const financeLoadBlock = finance.slice(finance.indexOf("const financeSettled="), finance.indexOf("const financeResults="));
assert.ok(financeLoadBlock.includes('interventionExpenseApi({action:"list"})'),
  "intervention expense list must be part of the concurrent initial finance load");
assert.ok(financeLoadBlock.includes("payrollEnsurePromise"),
  "payroll preparation must be included in the concurrent initial finance load");
