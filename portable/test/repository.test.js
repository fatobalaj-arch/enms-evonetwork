"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { assertRole, stripPrivateFields, containsPrivateFields } = require("../src/repository");

test("workers cannot read financial entity classes", () => {
  assert.throws(() => assertRole({ role: "worker" }, "position_prices", "read"), /autorizim/);
  assert.throws(() => assertRole({ role: "worker" }, "payroll", "read"), /autorizim/);
});
test("workers can read operational modules but cannot administer projects", () => {
  assert.doesNotThrow(() => assertRole({ role: "worker" }, "interventions", "read"));
  assert.throws(() => assertRole({ role: "worker" }, "projects", "write"), /autorizim/);
});
test("admin can access finance and prices", () => {
  assert.doesNotThrow(() => assertRole({ role: "admin" }, "position_prices", "read"));
  assert.doesNotThrow(() => assertRole({ role: "admin" }, "payroll", "write"));
});
test("private financial fields are removed recursively from worker results", () => {
  const clean = stripPrivateFields({ name: "A", unit_price: 0.34, nested: { salary: 500, count: 4 } });
  assert.deepEqual(clean, { name: "A", nested: { count: 4 } });
});
test("private fields are rejected recursively in worker writes", () => {
  assert.equal(containsPrivateFields({ details: [{ total_price: 10 }] }), true);
  assert.equal(containsPrivateFields({ quantity: 10, unit: "m" }), false);
});
test("unknown entities and invalid roles fail closed", () => {
  assert.throws(() => assertRole({ role: "worker" }, "arbitrary_table", "read"), /autorizim/);
  assert.throws(() => assertRole({ role: "guest" }, "interventions", "read"), /Sesioni/);
});
