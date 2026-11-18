"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { assertRole, stripPrivateFields, containsPrivateFields, assertWorkerOwnership, assertInstallationClaim } = require("../src/repository");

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

test("workers cannot forge ownership fields in writes", () => {
  assert.equal(containsPrivateFields({ created_by_user_id: "other-user" }), true);
  assert.equal(containsPrivateFields({ nested: { claimed_by_user_id: "other-user" } }), true);
});
test("workers can only update entities owned by their account", () => {
  const actor = { user_id: "worker-1", role: "worker" };
  assert.doesNotThrow(() => assertWorkerOwnership(actor, { created_by_user_id: "worker-1" }));
  assert.doesNotThrow(() => assertWorkerOwnership(actor, { assigned_worker_id: "worker-1" }));
  assert.doesNotThrow(() => assertWorkerOwnership(actor, { created_by_user_id: "worker-1", worker_user_id: "worker-1" }));
  assert.throws(() => assertWorkerOwnership(actor, { created_by_user_id: "worker-2" }), /vetëm regjistrimet/);
  assert.throws(() => assertWorkerOwnership(actor, { created_by_user_id: "worker-1", assigned_worker_id: "worker-2" }), /vetëm regjistrimet/);
  assert.throws(() => assertWorkerOwnership(actor, {}), /vetëm regjistrimet/);
});

test("offline installation claim is allowed only while unclaimed or already owned", () => {
  const actor = { user_id: "worker-1", role: "worker" };
  assert.doesNotThrow(() => assertInstallationClaim(actor, { status: "open" }, { action: "claim" }));
  assert.doesNotThrow(() => assertInstallationClaim(actor, { claimed_by_user_id: "worker-1" }, { action: "claim", comment: "Po e marr" }));
  assert.throws(() => assertInstallationClaim(actor, { claimed_by_user_id: "worker-2" }, { action: "claim" }), /punëtor tjetër/);
  assert.throws(() => assertInstallationClaim(actor, { status: "open" }, { action: "claim", price: 5 }), /fusha të palejuara/);
});

test("worker operation matrix blocks opening installations and interventions", () => {
  const worker = { user_id: "worker-1", role: "worker" };
  assert.throws(() => assertRole(worker, "installations", "write", "create"), /nuk ka autorizim/);
  assert.doesNotThrow(() => assertRole(worker, "installations", "write", "action"));
  assert.throws(() => assertRole(worker, "interventions", "write", "create"), /nuk ka autorizim/);
  assert.doesNotThrow(() => assertRole(worker, "interventions", "write", "update"));
  assert.throws(() => assertRole(worker, "daily_reports", "write", "delete"), /nuk ka autorizim/);
});
