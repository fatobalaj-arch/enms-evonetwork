"use strict";
const assert = require("node:assert/strict");
const { CONFIG_GROUPS, validateConfigChange, createMemoryConfigAdapter } = require("../lib/evo-admin-config.cjs");

assert.ok(CONFIG_GROUPS.length >= 5);
assert.equal(validateConfigChange({ group: "modules", values: { enabled: true } }).valid, true);
assert.equal(validateConfigChange({ group: "modules", values: { sort_order: 10 } }).valid, true);
assert.equal(validateConfigChange({ group: "projects", values: { visibility: "active" } }).valid, true);
assert.equal(validateConfigChange({ group: "profiles", values: { role: "admin" } }).valid, false);
assert.equal(validateConfigChange({ group: "modules", values: { role: "admin" } }).valid, false);
assert.equal(validateConfigChange({ group: "modules", values: { enabled: "true" } }).valid, false);
assert.equal(validateConfigChange({ group: "modules", values: { sort_order: -1 } }).valid, false);
assert.equal(validateConfigChange({ group: "projects", values: { visibility: "public" } }).valid, false);
assert.equal(validateConfigChange({ group: "contracts", values: { active_contract_id: "not-a-uuid" } }).valid, false);
assert.equal(validateConfigChange({ group: "modules", values: { enabled: true, password: "x" } }).valid, false);
assert.equal(validateConfigChange({ group: "modules", values: { enabled: true, display_name: " " } }).valid, false);
assert.equal(validateConfigChange(JSON.parse('{"group":"notifications","values":{"schedule":{"nested":{"__proto__":"blocked"}}}}')).valid, false);

const store = createMemoryConfigAdapter({ modules: { enabled: false } });
assert.equal(store.read().revision, 0);
assert.equal(store.write({ group: "modules", values: { enabled: true } }).revision, 1);
assert.equal(store.read().values.modules.enabled, true);
assert.equal(store.rollback(0).values.modules.enabled, false);
assert.equal(store.read().revision, 2);
assert.equal(store.history().length, 2);
assert.throws(() => store.rollback(99), /nuk ekziston/);
assert.throws(() => store.rollback(-1), /nuk ekziston/);
assert.throws(() => createMemoryConfigAdapter([]), /nuk është e sigurt/);
console.log("PASS EVO admin config schema, strict value validation, isolation, version history and rollback");
