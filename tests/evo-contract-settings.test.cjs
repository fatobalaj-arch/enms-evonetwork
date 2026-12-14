"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(root, "assets/app.js"), "utf8");
const migration = fs.readFileSync(
  path.join(root, "supabase/migrations/20261122192845_evo_contract_default_future_projects_only_20261122.sql"),
  "utf8"
);

test("Projects route awaits the default contract settings panel", () => {
  assert.match(app, /if\(admin\(\)\)\{await loadDefaultContractSettings\(\);/);
  assert.match(app, /async function loadDefaultContractSettings\(\)/);
});

test("default contract selector persists through the protected RPC", () => {
  assert.match(app, /db\.rpc\("evo_set_default_contract"/);
  assert.match(app, /evoSaveProjectDefaultContract/);
  assert.match(app, /evoProjectDefaultContractStatus/);
});

test("changing the default contract does not claim to rewrite existing projects", () => {
  assert.match(migration, /'applies_to','new_projects_only'/);
  assert.match(app, /Projektet ekzistuese, raportet dhe historiku financiar nuk ndryshohen/);
  assert.doesNotMatch(app, /projects_updated/);
});

test("finance contract selector describes the future-project-only behavior", () => {
  assert.match(app, /Vendos kontratën për projektet e reja/);
  assert.match(app, /do të përdoret vetëm për projektet e reja/);
});
