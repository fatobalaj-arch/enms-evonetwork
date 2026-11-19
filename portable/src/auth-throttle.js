"use strict";
const crypto = require("node:crypto");

function createAuthThrottle(db, deviceId, options = {}) {
  const maxFailures = Math.max(3, Math.min(Number(options.maxFailures) || 5, 10));
  const windowMs = Math.max(60_000, Math.min(Number(options.windowMs) || 15 * 60_000, 60 * 60_000));
  const lockMs = Math.max(windowMs, Math.min(Number(options.lockMs) || 15 * 60_000, 24 * 60 * 60_000));
  function key(identity) {
    const normalized = String(identity || "").trim().replace(/\\s+/g, " ").toLocaleLowerCase();
    return crypto.createHmac("sha256", String(deviceId)).update(normalized).digest("hex");
  }
  function assertAllowed(identity, now = Date.now()) {
    const row = db.prepare("SELECT failed_attempts,window_started_at,locked_until FROM evo_auth_attempts WHERE identity_hash=?").get(key(identity));
    if (!row) return true;
    const lockedUntil = Date.parse(row.locked_until || "");
    if (Number.isFinite(lockedUntil) && lockedUntil > now) {
      const seconds = Math.ceil((lockedUntil - now) / 1000);
      throw new Error(`Shumë tentativa hyrjeje. Provo përsëri pas ${seconds} sekondash.`);
    }
    return true;
  }
  function recordFailure(identity, now = Date.now()) {
    const identityHash = key(identity);
    const timestamp = new Date(now).toISOString();
    const row = db.prepare("SELECT failed_attempts,window_started_at FROM evo_auth_attempts WHERE identity_hash=?").get(identityHash);
    const windowStart = Date.parse(row?.window_started_at || "");
    const inWindow = Number.isFinite(windowStart) && now - windowStart < windowMs;
    const failures = inWindow ? Number(row.failed_attempts) + 1 : 1;
    const startedAt = inWindow ? row.window_started_at : timestamp;
    const lockedUntil = failures >= maxFailures ? new Date(now + lockMs).toISOString() : null;
    db.prepare(`INSERT INTO evo_auth_attempts(identity_hash,failed_attempts,window_started_at,locked_until,updated_at)
      VALUES(?,?,?,?,?)
      ON CONFLICT(identity_hash) DO UPDATE SET failed_attempts=excluded.failed_attempts,
        window_started_at=excluded.window_started_at,locked_until=excluded.locked_until,updated_at=excluded.updated_at`)
      .run(identityHash, failures, startedAt, lockedUntil, timestamp);
    return { failures, lockedUntil };
  }
  function clear(identity) {
    return db.prepare("DELETE FROM evo_auth_attempts WHERE identity_hash=?").run(key(identity)).changes;
  }
  return Object.freeze({ assertAllowed, recordFailure, clear });
}
module.exports = { createAuthThrottle };
