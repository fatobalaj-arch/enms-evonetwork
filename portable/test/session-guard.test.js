"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { requireActiveSession } = require("../src/session-guard");

function fixture(activation, user = { user_id: "u1", display_name: "Worker", role: "worker", active: 1 }) {
  const database = {
    prepare(sql) {
      return { get: () => sql.includes("evo_device_activation") ? activation : user };
    }
  };
  const sessions = new Map([["token-1", { userId: "u1", expiresAt: Date.parse("2026-11-20T00:00:00Z") }]]);
  return { database, sessions };
}

test("allows a valid active session", () => {
  const f = fixture({ expires_at: "2026-11-21T00:00:00Z", revoked_at: null });
  assert.equal(requireActiveSession(f.database, f.sessions, "token-1", "device-1", Date.parse("2026-11-19T12:00:00Z")).user_id, "u1");
});

test("invalidates every session when activation is revoked", () => {
  const f = fixture({ expires_at: null, revoked_at: "2026-11-19T11:00:00Z" });
  assert.throws(() => requireActiveSession(f.database, f.sessions, "token-1", "device-1", Date.parse("2026-11-19T12:00:00Z")), /revokuar/);
  assert.equal(f.sessions.size, 0);
});

test("invalidates every session when activation expires", () => {
  const f = fixture({ expires_at: "2026-11-19T11:00:00Z", revoked_at: null });
  assert.throws(() => requireActiveSession(f.database, f.sessions, "token-1", "device-1", Date.parse("2026-11-19T12:00:00Z")), /skaduar/);
  assert.equal(f.sessions.size, 0);
});

test("fails closed when activation is missing or has invalid expiry", () => {
  for (const activation of [null, { expires_at: "not-a-date", revoked_at: null }]) {
    const f = fixture(activation);
    assert.throws(() => requireActiveSession(f.database, f.sessions, "token-1", "device-1", Date.parse("2026-11-19T12:00:00Z")), /Aktivizimi/);
    assert.equal(f.sessions.size, 0);
  }
});

test("rejects an inactive user without clearing other sessions", () => {
  const f = fixture({ expires_at: null, revoked_at: null }, { user_id: "u1", active: 0 });
  assert.throws(() => requireActiveSession(f.database, f.sessions, "token-1", "device-1"), /joaktive/);
  assert.equal(f.sessions.has("token-1"), false);
});
