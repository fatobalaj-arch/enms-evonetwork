"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "..");
const migrationDir = path.join(root, "supabase", "migrations");
const manifest = JSON.parse(fs.readFileSync(path.join(migrationDir, "PRODUCTION_BASELINE_MANIFEST.json"), "utf8"));
assert.equal(manifest.live_migration_count, 274, "manifest must contain the complete applied production baseline");
assert.equal(manifest.migrations.length, 274, "all live migrations must be represented");
const isMainBranch = process.env.GITHUB_REF === "refs/heads/main";
if (isMainBranch) {
  assert.equal(manifest.pending_migrations.length, 0, "main must not contain unapplied production migrations");
}

const entries = manifest.migrations;
const pending = manifest.pending_migrations || [];
const allEntries = [...entries, ...pending];
const expectedFiles = allEntries.map(x => x.version + "_" + x.name + ".sql").sort();
const actualFiles = fs.readdirSync(migrationDir).filter(x => x.endsWith(".sql")).sort();
assert.deepEqual(actualFiles, expectedFiles, "active migrations folder must contain exactly the applied baseline plus explicitly tracked pending migrations");

const archiveDir = path.join(root, "supabase", "migration_archive", "2026-12-21");
const archivedFiles = fs.readdirSync(archiveDir).filter(x => x.endsWith(".sql"));
assert.equal(archivedFiles.length, 108, "all previous repository migration files must remain preserved in the archive");

const versions = allEntries.map(x => x.version);
assert.equal(new Set(versions).size, versions.length, "migration versions must be unique");
for (const entry of allEntries) {
  const file = path.join(migrationDir, entry.version + "_" + entry.name + ".sql");
  const content = fs.readFileSync(file, "utf8");
  const checksum = crypto.createHash("md5").update(content).digest("hex");
  assert.equal(checksum, entry.checksum, "migration content differs from manifest: " + path.basename(file));
}
process.stdout.write("PASS production migration baseline: " + entries.length + " applied + " + pending.length + " explicitly tracked pending\n");
