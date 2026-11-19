"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createAuthThrottle } = require("../src/auth-throttle");

function fakeDb() {
  const rows = new Map();
  return {
    rows,
    prepare(sql) {
      if (sql.startsWith("SELECT failed_attempts")) return { get(id) { return rows.get(id) || null; } };
      if (sql.startsWith("INSERT INTO evo_auth_attempts")) return { run(id, failed, started, locked, updated) {
        rows.set(id, { failed_attempts: failed, window_started_at: started, locked_until: locked, updated_at: updated });
        return { changes: 1 };
      } };
      if (sql.startsWith("DELETE FROM evo_auth_attempts")) return { run(id) {
        const changes = rows.delete(id) ? 1 : 0; return { changes };
      } };
      throw new Error("SQL i papritur: " + sql);
    }
  };
}

test("login throttling locks after five failed attempts and clears after success", () => {
  const db = fakeDb();
  const throttle = createAuthThrottle(db, "EVO-TEST-DEVICE");
  const start = Date.parse("2026-11-19T08:00:00.000Z");
  for (let i = 0; i < 4; i++) throttle.recordFailure("worker", start + i * 1000);
  assert.doesNotThrow(() => throttle.assertAllowed("worker", start + 5000));
  const result = throttle.recordFailure("worker", start + 5000);
  assert.ok(result.lockedUntil);
  assert.throws(() => throttle.assertAllowed("worker", start + 6000), /Shumë tentativa/);
  assert.equal(throttle.clear("worker"), 1);
  assert.doesNotThrow(() => throttle.assertAllowed("worker", start + 7000));
});

test("login throttling normalizes identity and isolates devices", () => {
  const db = fakeDb();
  const one = createAuthThrottle(db, "DEVICE-1");
  const two = createAuthThrottle(db, "DEVICE-2");
  one.recordFailure(" Worker  One ", Date.parse("2026-11-19T08:00:00.000Z"));
  one.recordFailure("worker one", Date.parse("2026-11-19T08:00:01.000Z"));
  assert.equal(db.rows.size, 1, "same normalized identity must share one counter");
  two.recordFailure("worker one", Date.parse("2026-11-19T08:00:01.000Z"));
  assert.equal(db.rows.size, 2, "different devices must use separate counters");
});
