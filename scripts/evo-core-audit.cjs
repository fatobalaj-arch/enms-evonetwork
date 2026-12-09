"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { runCoreAudit, buildRepairPlan } = require("../lib/evo-core.cjs");

const report = runCoreAudit({ root: path.resolve(__dirname, "..") });
const output = path.resolve(process.cwd(), "evo-core-health.json");
fs.writeFileSync(output, JSON.stringify({ ...report, repairPlan: buildRepairPlan(report) }, null, 2) + "\n");
console.log(JSON.stringify(report.summary));
console.log("EVO CORE report:", output);
if (!report.summary.healthy) process.exitCode = 1;
