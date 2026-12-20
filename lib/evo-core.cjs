"use strict";

// EVO CORE is deliberately dependency-free. It audits known system invariants;
// it never edits source code, finance rows, contracts, or production data.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const REQUIRED_FILES = [
  "assets/app.js",
  "assets/evo-core-panel.js",
  "api/evo-core.js",
  "lib/evo-core-operations.cjs",
  "assets/evo-report-intelligence.js",
  "lib/evo-intelligence.cjs",
  "api/reports.js",
  "api/workers/manage.js",
  "api/installations.js",
  "api/gpon/reports.js",
  "api/priority-tasks.js",
  "api/intervention-expenses.js",
  "supabase/functions/evo-project-closeout-worker/index.ts",
  "scripts/check-regressions.cjs",
  "tests/evo-intelligence.test.cjs"
];

const SYNTAX_FILES = REQUIRED_FILES.filter(file => /\.(?:js|cjs)$/.test(file));
const REQUIRED_SCRIPTS = ["test", "test:intelligence", "test:regressions", "check:syntax"];

function finding(id, severity, status, message, details = {}) {
  return { id, severity, status, message, details };
}

function runCoreAudit(options = {}) {
  const root = path.resolve(options.root || process.cwd());
  const checks = [];
  const add = item => checks.push(item);

  for (const file of REQUIRED_FILES) {
    const exists = fs.existsSync(path.join(root, file));
    add(finding("file:" + file, "critical", exists ? "pass" : "fail",
      exists ? "Moduli i domosdoshëm ekziston." : "Mungon moduli i domosdoshëm.", { file }));
  }

  let manifest = null;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    add(finding("manifest:json", "critical", "pass", "package.json është JSON valid."));
  } catch (error) {
    add(finding("manifest:json", "critical", "fail", "package.json nuk mund të lexohet.", { error: error.message }));
  }

  for (const name of REQUIRED_SCRIPTS) {
    const exists = Boolean(manifest && manifest.scripts && manifest.scripts[name]);
    add(finding("script:" + name, "high", exists ? "pass" : "fail",
      exists ? "Komanda e kontrollit është e regjistruar." : "Mungon komanda e kontrollit.", { name }));
  }

  const node = options.node || process.execPath;
  for (const file of SYNTAX_FILES) {
    if (!fs.existsSync(path.join(root, file))) continue;
    const result = spawnSync(node, ["--check", path.join(root, file)], {
      cwd: root, encoding: "utf8", timeout: 20000
    });
    const ok = result.status === 0;
    add(finding("syntax:" + file, "critical", ok ? "pass" : "fail",
      ok ? "Sintaksa është valide." : "U zbulua gabim sintakse.",
      { file, exitCode: result.status, output: String(result.stderr || result.stdout || "").slice(0, 2000) }));
  }

  const failures = checks.filter(item => item.status === "fail");
  const warnings = checks.filter(item => item.severity === "warning" && item.status !== "pass");
  return {
    engine: "EVO CORE",
    version: 1,
    generatedAt: new Date().toISOString(),
    mode: "read_only_audit",
    summary: {
      total: checks.length,
      passed: checks.length - failures.length,
      failed: failures.length,
      warnings: warnings.length,
      healthy: failures.length === 0
    },
    checks,
    repairPolicy: {
      automaticChangesAllowed: false,
      reason: "Ndryshimet në kod, financa, kontrata dhe databazë kërkojnë kontroll, kopje rezervë dhe miratim.",
      nextStep: failures.length ? "Kërkohet riparim i kontrolluar për gjetjet e dështuara." : "Vazhdo monitorimin dhe testet e integrimit."
    }
  };
}

function buildRepairPlan(report) {
  const checks = Array.isArray(report?.checks) ? report.checks : [];
  return checks.filter(item => item.status === "fail").map(item => ({
    findingId: item.id,
    action: "manual_review",
    autoApply: false,
    reason: "Nuk lejohet ndryshim automatik i kodit ose të dhënave pa verifikim."
  }));
}

module.exports = { REQUIRED_FILES, runCoreAudit, buildRepairPlan };
