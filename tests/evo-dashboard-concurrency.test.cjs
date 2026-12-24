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
