"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { CONFIG_GROUPS, validateConfigChange, createMemoryConfigAdapter } = require("../lib/evo-admin-config.cjs");

assert.equal(CONFIG_GROUPS.length, 1);
const adminConfigApi = fs.readFileSync(require("node:path").join(__dirname, "../api/admin-config.js"), "utf8");
const app = fs.readFileSync(require("node:path").join(__dirname, "../assets/app.js"), "utf8");
const adminConfigUi = fs.readFileSync(require("node:path").join(__dirname, "../assets/evo-admin-config.js"), "utf8");
assert.ok(app.includes("window.evoGetSession=async()=>{const {data,error}=await db.auth.getSession();if(error)throw error;return data.session;}"), "EVO must expose a session bridge to authenticated feature modules");
assert.ok(adminConfigUi.includes("window.evoGetSession()"), "admin config must use the shared EVO session bridge");
assert.ok(!adminConfigUi.includes("evoCoreGetSession"), "admin config must not depend on the retired core-named bridge");
const index = fs.readFileSync(require("node:path").join(__dirname, "../index.html"), "utf8");
const inlineHandlers = new Set([index, app].flatMap(source => [...source.matchAll(/onclick\\s*=\\s*\\\\?["']\\s*([A-Za-z_$][\\w$]*)\\s*\\(/g)].map(match => match[1])));
const windowExports = new Set(["document"]);
for (const match of app.matchAll(/Object\\.assign\\(window,\\{([\\s\\S]*?)\\}\\);/g)) {
  for (const entry of match[1].split(",")) windowExports.add(entry.trim().split(":")[0]);
}
for (const match of app.matchAll(/window\\.([A-Za-z_$][\\w$]*)\\s*=/g)) windowExports.add(match[1]);
for (const handler of inlineHandlers) {
  assert.ok(windowExports.has(handler), "inline button handler must be globally callable: " + handler);
}

assert.ok(adminConfigApi.includes("db.authClient.auth.getUser(token)"), "admin config must verify the JWT through the Supabase auth client");
assert.ok(!adminConfigApi.includes("db.auth.getUser(token)"), "admin config must not call getUser on the Supabase client wrapper");
assert.equal(validateConfigChange({ group: "modules", values: { admin_page_labels: { buildingbook: "Libri Ndërtimor", adminconfig: "Konfigurimi", positions: "Pozicionet" } } }).valid, true);
assert.equal(validateConfigChange({ group: "modules", values: { enabled: true } }).valid, false);
assert.equal(validateConfigChange({ group: "modules", values: { admin_page_labels: { dashboard: "Paneli i fshehtë" } } }).valid, false);
assert.equal(validateConfigChange({ group: "modules", values: { admin_page_labels: { buildingbook: "<script>" } } }).valid, true);
assert.equal(validateConfigChange({ group: "projects", values: { visibility: "active" } }).valid, false);
assert.equal(validateConfigChange({ group: "profiles", values: { role: "admin" } }).valid, false);
assert.equal(validateConfigChange({ group: "modules", values: { role: "admin" } }).valid, false);
assert.equal(validateConfigChange({ group: "modules", values: { enabled: "true" } }).valid, false);
assert.equal(validateConfigChange({ group: "modules", values: { sort_order: -1 } }).valid, false);
assert.equal(validateConfigChange({ group: "projects", values: { visibility: "public" } }).valid, false);
assert.equal(validateConfigChange({ group: "contracts", values: { active_contract_id: "not-a-uuid" } }).valid, false);
assert.equal(validateConfigChange({ group: "modules", values: { enabled: true, password: "x" } }).valid, false);
assert.equal(validateConfigChange({ group: "modules", values: { enabled: true, display_name: " " } }).valid, false);
assert.equal(validateConfigChange(JSON.parse('{"group":"notifications","values":{"schedule":{"nested":{"__proto__":"blocked"}}}}')).valid, false);

const store = createMemoryConfigAdapter({ modules: { admin_page_labels: { buildingbook: "Libri Ndërtimor" } } });
assert.equal(store.read().revision, 0);
assert.equal(store.write({ group: "modules", values: { admin_page_labels: { buildingbook: "Libri" } } }).revision, 1);
assert.equal(store.read().values.modules.admin_page_labels.buildingbook, "Libri");
assert.equal(store.rollback(0).values.modules.admin_page_labels.buildingbook, "Libri Ndërtimor");
assert.equal(store.read().revision, 2);
assert.equal(store.history().length, 2);
assert.throws(() => store.rollback(99), /nuk ekziston/);
assert.throws(() => store.rollback(-1), /nuk ekziston/);
assert.throws(() => createMemoryConfigAdapter([]), /nuk është e sigurt/);
console.log("PASS EVO admin config schema, strict value validation, isolation, version history and rollback");
