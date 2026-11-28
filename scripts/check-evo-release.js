"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const html = fs.readFileSync("index.html", "utf8");
const app = fs.readFileSync("assets/app.js", "utf8");
const sw = fs.readFileSync("public-sw.js", "utf8");
const errors = [];
function check(condition, message) { if (!condition) errors.push(message); }
const appRef = html.match(/<script\\s+src=["']\\/assets\\/app\\.js\\?v=(\\d+)["']/i);
const swVersion = sw.match(/CACHE_NAME=["']evo-shell-v(\\d+)["']/);
check(Boolean(appRef), "index.html must reference a versioned app.js asset");
check(Boolean(swVersion), "service worker must have a versioned shell cache");
check(Boolean(appRef) && appRef[1] === "67", "app.js asset version must be updated for this release");
check(Boolean(swVersion) && swVersion[1] === "18", "service worker shell cache must be bumped for this release");
check(html.includes("container-name:evoWorkerDashboard"), "worker dashboard must use content-width responsive rules");
check(html.includes("@container evoWorkerDashboard (max-width:1150px)"), "tablet/narrow dashboard container breakpoint missing");
check(html.includes("@media(min-width:851px){#app #evoMobileNav{display:none!important"), "mobile nav must be hidden on desktop");
check(html.includes("white-space:normal!important;overflow-wrap:anywhere!important;word-break:normal!important"), "mobile nav labels must wrap");
check((html.match(/<style\\b/gi) || []).length === 1, "index.html should keep one consolidated style block");
check(!/navigator\\.geolocation|getCurrentPosition|watchPosition|evo_worker_locations|evo_worker_location_consents|evo_daily_report_locations/.test(app + html + sw), "GPS runtime code/schema references are forbidden in EVO");
check(app.includes("if(!window.__evoAppInitStarted)return;\\n if(!window.supabase)") , "startup guard must check SDK availability before locking initialization");
if (errors.length) { console.error("EVO release checks failed:\\n- " + errors.join("\\n- ")); process.exit(1); }
console.log("EVO release regression checks passed.");
