"use strict";

const fs = require("node:fs");
const assert = require("node:assert/strict");

const app = fs.readFileSync("assets/app.js", "utf8");
const index = fs.readFileSync("index.html", "utf8");

assert.doesNotMatch(app, /renderProjectKolaudim|exportProjectCollation/,
  "the legacy project financial closeout and Excel export must not remain in the active client bundle");
assert.doesNotMatch(app, /data-fin-tab="settlement"|financeSection\s*===\s*"settlement"/,
  "the retired settlement tab and route must not be reachable from finance navigation");
assert.match(app, /async function closeProject\(id\)[\s\S]*?status:"completed"[\s\S]*?Të gjitha raportet dhe historiku u ruajtën/,
  "project closure must remain available without launching the retired Excel workflow and must preserve history");
assert.match(app, /if\(page==="finances"\)\{\s*if\(!admin\(\)\)\{go\("dashboard"\);return\}/,
  "workers must remain blocked from the finance route");
assert.match(app, /admin\(\)\?db\.from\("evo_billing_entries"\)/,
  "billing snapshots must remain restricted to the administrator project view");
assert.match(index, /<button data-page="finances">[\s\S]*?Raportet financiare/,
  "the existing administrator finance module must remain in navigation");
assert.doesNotMatch(app, /Object\.assign\(window,\{[^}]*exportProjectCollation/,
  "the retired export handler must not be exposed globally");

console.log("PASS legacy closeout retirement guards (old Excel UI/export removed, project closure retained, worker finance access protected).");
