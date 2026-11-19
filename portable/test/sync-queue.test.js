"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createSyncQueue } = require("../src/sync-queue");

function fakeDb() {
  const state = {
    events: [
      { event_id: "e1", entity_type: "daily_reports", entity_id: "r1", state: "sending", occurred_at: "2026-11-19T07:00:00.000Z", attempts: 1, payload_json: "{}" },
      { event_id: "e2", entity_type: "daily_reports", entity_id: "r1", state: "pending", occurred_at: "2026-11-19T07:01:00.000Z", attempts: 0, payload_json: "{}" }
    ],
    entity: { cloud_id: null, cloud_version: 2, sync_state: "pending" }
  };
  const db = {
    transaction(fn) { return () => fn(); },
    prepare(sql) {
      if (sql.includes("SET state='pending'") && sql.includes("WHERE state='sending'")) {
        return { run() {
          let changes = 0;
          for (const e of state.events) if (e.state === "sending") { e.state = "pending"; changes++; }
          return { changes };
        } };
      }
      if (sql.includes("SELECT event_id,entity_type,entity_id,operation,base_cloud_version")) {
        return { all(_now, limit) {
          return state.events.filter(e => ["pending", "failed"].includes(e.state))
            .filter(e => !state.events.some(other => other.entity_type === e.entity_type &&
              other.entity_id === e.entity_id && ["pending", "sending", "failed", "conflict"].includes(other.state) &&
              (other.occurred_at < e.occurred_at || (other.occurred_at === e.occurred_at && other.event_id < e.event_id))))
            .slice(0, limit).map(e => ({ ...e, operation: "update", base_cloud_version: 2, actor_user_id: "w1", device_id: "D1" }));
        } };
      }
      if (sql.includes("SET state='sending'") && sql.includes("attempts=attempts+1")) {
        return { run(id) { const e = state.events.find(x => x.event_id === id);
          if (!e || !["pending", "failed"].includes(e.state)) return { changes: 0 };
          e.state = "sending"; e.attempts++; return { changes: 1 }; } };
      }
      if (sql.startsWith("SELECT entity_type,entity_id,state")) {
        return { get(id) { const e = state.events.find(x => x.event_id === id); return e && { ...e }; } };
      }
      if (sql.includes("SET state='synced'")) {
        return { run(_now, id) {
          const e = state.events.find(x => x.event_id === id);
          if (!e || e.state !== "sending") return { changes: 0 };
          e.state = "synced"; return { changes: 1 };
        } };
      }
      if (sql.includes("UPDATE evo_local_entities") && sql.includes("sync_state=CASE WHEN EXISTS")) {
        return { run(cloudId, version, version2, type, id) {
          state.entity.cloud_id = cloudId || state.entity.cloud_id;
          state.entity.cloud_version = Math.max(state.entity.cloud_version || 0, version, version2);
          const outstanding = state.events.some(e => e.entity_type === type && e.entity_id === id &&
            ["pending", "sending", "failed", "conflict"].includes(e.state));
          state.entity.sync_state = outstanding ? "pending" : "clean";
          return { changes: 1 };
        } };
      }
      throw new Error("SQL i papritur në test: " + sql);
    }
  };
  return { db, state };
}

test("recovery requeues interrupted sends without changing event identity", () => {
  const { db, state } = fakeDb();
  const queue = createSyncQueue(db);
  assert.equal(queue.recoverInterrupted(), 1);
  assert.equal(state.events[0].event_id, "e1");
  assert.equal(state.events[0].state, "pending");
  assert.equal(state.events[1].state, "pending");
});

test("acknowledging one event does not clean an entity with another pending event", () => {
  const { db, state } = fakeDb();
  const queue = createSyncQueue(db);
  // Simulate the first event being claimed while a later edit remains pending.
  state.events[0].state = "sending";
  queue.acknowledge("e1", { cloud_id: "cloud-r1", cloud_version: 3 });
  assert.equal(state.events[0].state, "synced");
  assert.equal(state.entity.sync_state, "pending");
  assert.equal(state.entity.cloud_version, 3);
});

test("acknowledgement never downgrades the stored cloud version", () => {
  const { db, state } = fakeDb();
  const queue = createSyncQueue(db);
  state.events[0].state = "sending";
  queue.acknowledge("e1", { cloud_version: 1 });
  assert.equal(state.entity.cloud_version, 2);
});

test("events for the same entity are sent in order, never in parallel", () => {
  const { db, state } = fakeDb();
  const queue = createSyncQueue(db);
  state.events[0].state = "pending";
  const first = queue.claimBatch(10);
  assert.deepEqual(first.map(x => x.event_id), ["e1"]);
  assert.equal(state.events[0].state, "sending");
  assert.equal(state.events[1].state, "pending");
  queue.acknowledge("e1", { cloud_version: 3 });
  const second = queue.claimBatch(10);
  assert.deepEqual(second.map(x => x.event_id), ["e2"]);
  assert.equal(state.events[1].state, "sending");
});
