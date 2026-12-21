"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");

const migration = fs.readFileSync("supabase/migrations/20261221124556_20261221000100_evo_missing_fk_supporting_indexes.sql", "utf8");
const advisorMigration = fs.readFileSync("supabase/migrations/20261221150000_evo_priority_project_fk_and_feed_policy_perf.sql", "utf8");
const expected = [
  ["priority task target project FK", /evo_priority_tasks_target_project_id_idx[\\s\\S]*?on public\\.evo_priority_tasks\\(target_project_id\\)/i],
  ["admin config updated_by", /evo_admin_config_updated_by_idx[\s\S]*?on public\.evo_admin_config\(updated_by\)/i],
  ["admin config history changed_by", /evo_admin_config_history_changed_by_idx[\s\S]*?on public\.evo_admin_config_history\(changed_by\)/i],
  ["absence archive closed_by", /evo_worker_absence_monthly_closeouts_closed_by_idx[\s\S]*?on public\.evo_worker_absence_monthly_closeouts\(closed_by\)[\s\S]*?where closed_by is not null/i],
  ["absence created_by", /evo_worker_absences_created_by_idx[\s\S]*?on public\.evo_worker_absences\(created_by\)/i],
  ["absence voided_by", /evo_worker_absences_voided_by_idx[\s\S]*?on public\.evo_worker_absences\(voided_by\)[\s\S]*?where voided_by is not null/i]
];
const advisorExpected = [
  ["report feed auth initplan", /worker_id = \\(select auth\\.uid\\(\\)\\)[\\s\\S]*?\\(select private\\.is_admin\\(\\)\\)/i],
  ["priority feed auth initplan", /claimed_by = \\(select auth\\.uid\\(\\)\\)[\\s\\S]*?\\(select private\\.is_admin\\(\\)\\)/i]
];
let failed = 0;
for (const [name, pattern] of expected) {
  const ok = pattern.test(migration);
  process.stdout.write(`${ok ? "PASS" : "FAIL"} foreign-key index: ${name}\n`);
  if (!ok) failed++;
}
for (const [name, pattern] of advisorExpected) {
  const ok = pattern.test(advisorMigration);
  process.stdout.write(`${ok ? "PASS" : "FAIL"} advisor remediation: ${name}\\n`);
  if (!ok) failed++;
}
assert.equal(failed, 0, `${failed} schema performance checks failed`);
