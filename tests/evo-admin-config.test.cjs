"use strict";
const assert = require("node:assert/strict");
const { CONFIG_GROUPS, validateConfigChange, createMemoryConfigAdapter } = require("../lib/evo-admin-config.cjs");

assert.ok(CONFIG_GROUPS.length >= 5);
assert.equal(validateConfigChange({ group: "modules", values: { enabled: true } }).valid, true);
assert.equal(validateConfigChange({ group: "profiles", values: { role: "admin" } }).valid, false);
assert.equal(validateConfigChange({ group: "modules", values: { role: "admin" } }).valid, false);
assert.equal(validateConfigChange({ group: "modules", values: { enabled: true, password: "x" } }).valid, false);

const store = createMemoryConfigAdapter({ modules: { enabled: false } });
assert.equal(store.read().revision, 0);
assert.equal(store.write({ group: "modules", values: { enabled: true } }).revision, 1);
assert.equal(store.read().values.modules.enabled, true);
assert.equal(store.rollback(0).values.modules.enabled, false);
assert.equal(store.read().revision, 2);
assert.equal(store.history().length, 2);
assert.throws(() => store.rollback(99), /nuk ekziston/);
console.log("PASS EVO admin config schema, isolation, version history and rollback");
