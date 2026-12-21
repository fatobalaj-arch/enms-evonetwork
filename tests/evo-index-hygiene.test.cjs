"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migrationPath = path.join(__dirname, "../supabase/migration_archive/2026-12-21/20261216000100_remove_redundant_exact_indexes.sql");
const sql = fs.readFileSync(migrationPath, "utf8");
assert.match(sql, /DROP INDEX IF EXISTS public\.evo_contract_items_contract_idx;/);
assert.match(sql, /DROP INDEX IF EXISTS public\.evo_work_report_intelligence_report_idx;/);
assert.doesNotMatch(sql, /DROP\s+TABLE|TRUNCATE|DELETE\s+FROM|DROP\s+CONSTRAINT/i);
assert.equal((sql.match(/DROP INDEX IF EXISTS/g) || []).length, 2);
console.log("PASS EVO exact duplicate index cleanup migration guard");
