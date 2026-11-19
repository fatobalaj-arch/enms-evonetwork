"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { assertRole, stripPrivateFields, containsPrivateFields, assertWorkerOwnership, assertInstallationClaim, assertInterventionAction, createLocalRepository } = require("../src/repository");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { openDatabase, closeDatabase } = require("../src/db");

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
  assert.throws(() => assertInstallationClaim(actor, { status: "completed" }, { action: "claim" }), /përfunduar ose anuluar/);
  assert.throws(() => assertInstallationClaim(actor, { status: "in_progress" }, { action: "claim" }), /gjendje të hapur/);
  assert.doesNotThrow(() => assertInstallationClaim(actor, { claimed_by_user_id: "worker-1" }, { action: "claim", comment: "Po e marr" }));
  assert.throws(() => assertInstallationClaim(actor, { claimed_by_user_id: "worker-2" }, { action: "claim" }), /punëtor tjetër/);
  assert.throws(() => assertInstallationClaim(actor, { worker_user_id: "worker-2" }, { action: "claim" }), /punëtor tjetër/);
  assert.throws(() => assertInstallationClaim(actor, { claimed_by_user_id: "worker-1", assigned_worker_id: "worker-2" }, { action: "claim" }), /punëtor tjetër/);
  assert.throws(() => assertInstallationClaim(actor, { status: "open" }, { action: "claim", price: 5 }), /fusha të palejuara/);
});

test("worker operation matrix blocks opening installations and interventions", () => {
  const worker = { user_id: "worker-1", role: "worker" };
  assert.throws(() => assertRole(worker, "installations", "write", "create"), /nuk ka autorizim/);
  assert.doesNotThrow(() => assertRole(worker, "installations", "write", "action"));
  assert.throws(() => assertRole(worker, "interventions", "write", "create"), /nuk ka autorizim/);
  assert.throws(() => assertRole(worker, "interventions", "write", "update"), /nuk ka autorizim/);
  assert.throws(() => assertRole(worker, "daily_reports", "write", "delete"), /nuk ka autorizim/);
});

test("partial entity update preserves project_id in local entity and sync outbox", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "evo-repository-project-"));
  let db;
  try {
    db = await openDatabase(path.join(root, "data", "evo.db"), "Repo-Test-Passphrase-2026!");
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO evo_local_users
      (user_id,login_name,display_name,role,password_hash,active,created_at,updated_at)
      VALUES ('admin-1','admin','Admin','admin','$argon2id$test',1,?,?)`).run(now, now);
    const repository = createLocalRepository(db, { deviceId: "EVO-TEST-DEVICE" });
    repository.save("admin-1", "projects", "project-1", { name: "Rahovica" }, "create", "project-cloud-1");
    repository.save("admin-1", "projects", "project-1", { name: "Rahovica - update" }, "update", null);
    const entity = db.prepare("SELECT project_id FROM evo_local_entities WHERE entity_type='projects' AND entity_id='project-1'").get();
    const event = db.prepare("SELECT payload_json FROM evo_sync_outbox WHERE entity_type='projects' AND entity_id='project-1' ORDER BY occurred_at DESC,event_id DESC LIMIT 1").get();
    assert.equal(entity.project_id, "project-cloud-1");
    assert.equal(JSON.parse(event.payload_json).project_id, "project-cloud-1");
  } finally {
    if (db) closeDatabase(db);
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("interventions are shared but worker claim and close actions are ownership-safe", () => {
  const worker = { user_id: "worker-1", role: "worker" };
  assert.doesNotThrow(() => assertRole(worker, "interventions", "read"));
  assert.doesNotThrow(() => assertRole(worker, "interventions", "write", "action"));
  assert.throws(() => assertRole(worker, "interventions", "write", "update"), /nuk ka autorizim/);
  assert.equal(assertInterventionAction(worker, { is_active: true }, { action: "claim" }), "claim");
  assert.throws(() => assertInterventionAction(worker, { is_active: true, claimed_by: "worker-2" }, { action: "claim" }), /punëtor tjetër/);
  assert.equal(assertInterventionAction(worker, { is_active: true, claimed_by_user_id: "worker-1" }, { action: "close", comment: "Riparimi u krye" }), "close");
  assert.throws(() => assertInterventionAction(worker, { is_active: true, claimed_by_user_id: "worker-2" }, { action: "close", comment: "Riparimi u krye" }), /Vetëm punëtori/);
  assert.throws(() => assertInterventionAction(worker, { is_active: true, claimed_by_user_id: "worker-1" }, { action: "close", comment: "Jo" }), /3 deri në 3000/);
  assert.throws(() => assertInterventionAction(worker, { is_active: false, claimed_by_user_id: "worker-1" }, { action: "close", comment: "U krye" }), /mbyllur tashmë/);
  assert.throws(() => assertInterventionAction(worker, { is_active: true }, { action: "claim", price: 100 }), /fusha të palejuara/);
});

test("worker-owned records are filtered before pagination", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "evo-repository-pagination-"));
  let db;
  try {
    db = await openDatabase(path.join(root, "data", "evo.db"), "Repo-Test-Passphrase-2026!");
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO evo_local_users
      (user_id,login_name,display_name,role,password_hash,active,created_at,updated_at)
      VALUES ('worker-1','worker','Worker','worker','$argon2id$test',1,?,?)`).run(now, now);
    const insert = db.prepare(`INSERT INTO evo_local_entities
      (entity_type,entity_id,payload_json,local_version,sync_state,created_at,updated_at)
      VALUES ('daily_reports',?,?,1,'clean',?,?)`);
    for (let i = 0; i < 205; i++) {
      const stamp = new Date(Date.now() + i * 1000).toISOString();
      insert.run("other-" + i, JSON.stringify({ created_by_user_id: "worker-other" }), stamp, stamp);
    }
    insert.run("mine-old", JSON.stringify({ created_by_user_id: "worker-1" }), "2020-01-01T00:00:00.000Z", "2020-01-01T00:00:00.000Z");
    const repository = createLocalRepository(db, { deviceId: "EVO-TEST-DEVICE" });
    const rows = repository.list("worker-1", "daily_reports", { limit: 1 });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].entity_id, "mine-old");
  } finally {
    if (db) closeDatabase(db);
    fs.rmSync(root, { recursive: true, force: true });
  }
});


test("intervention claim and close persist safe state and append outbox events", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "evo-intervention-flow-"));
  let db;
  try {
    db = await openDatabase(path.join(root, "data", "evo.db"), "Repo-Test-Passphrase-2026!");
    const now = new Date().toISOString();
    const addUser = db.prepare(`INSERT INTO evo_local_users
      (user_id,login_name,display_name,role,password_hash,active,created_at,updated_at)
      VALUES (?,?,?,?, '$argon2id$test',1,?,?)`);
    addUser.run("admin-1", "admin", "Admin", "admin", now, now);
    addUser.run("worker-1", "worker", "Worker", "worker", now, now);
    const repository = createLocalRepository(db, { deviceId: "EVO-TEST-DEVICE" });

    repository.save("admin-1", "interventions", "intervention-1", {
      title: "Kontrollo lidhjen", is_active: true, location: "Rahovica"
    }, "create");
    const claim = repository.save("worker-1", "interventions", "intervention-1", {
      action: "claim", comment: "Po e marr përsipër"
    }, "action");
    let row = db.prepare("SELECT payload_json,sync_state FROM evo_local_entities WHERE entity_type='interventions' AND entity_id='intervention-1'").get();
    let payload = JSON.parse(row.payload_json);
    assert.equal(payload.claimed_by_user_id, "worker-1");
    assert.equal(payload.claim_status, "pending_sync");
    assert.equal(payload.is_active, true);
    assert.equal(row.sync_state, "pending");

    const close = repository.save("worker-1", "interventions", "intervention-1", {
      action: "close", comment: "Lidhja u kontrollua dhe u rregullua"
    }, "action");
    row = db.prepare("SELECT payload_json,sync_state FROM evo_local_entities WHERE entity_type='interventions' AND entity_id='intervention-1'").get();
    payload = JSON.parse(row.payload_json);
    assert.equal(payload.is_active, false);
    assert.ok(payload.closed_at);
    assert.equal(payload.completion_comment, "Lidhja u kontrollua dhe u rregullua");
    assert.equal(row.sync_state, "pending");

    const events = db.prepare("SELECT event_id,operation,payload_json FROM evo_sync_outbox WHERE entity_type='interventions' AND entity_id='intervention-1' ORDER BY rowid").all();
    assert.equal(events.length, 3);
    assert.equal(events[0].operation, "create");
    assert.equal(events[1].event_id, claim.eventId);
    assert.equal(events[2].event_id, close.eventId);
    assert.equal(events[1].operation, "action");
    assert.equal(events[2].operation, "action");
    assert.equal(JSON.parse(events[1].payload_json).payload.claimed_by_user_id, "worker-1");
    assert.equal(JSON.parse(events[2].payload_json).payload.completion_comment, "Lidhja u kontrollua dhe u rregullua");
  } finally {
    if (db) closeDatabase(db);
    fs.rmSync(root, { recursive: true, force: true });
  }
});
