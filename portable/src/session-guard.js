"use strict";

function requireActiveSession(database, sessions, token, deviceId, now = Date.now()) {
  const key = String(token || "");
  const session = sessions.get(key);
  if (!session || session.expiresAt <= now) {
    sessions.delete(key);
    throw new Error("Sesioni ka skaduar. Hyr përsëri.");
  }

  const activation = database.prepare(
    "SELECT expires_at, revoked_at FROM evo_device_activation WHERE device_id = ?"
  ).get(deviceId);
  const expiry = activation?.expires_at ? Date.parse(activation.expires_at) : null;
  if (!activation || activation.revoked_at ||
      (activation.expires_at && !Number.isFinite(expiry)) ||
      (expiry !== null && expiry <= now)) {
    sessions.clear();
    throw new Error("Aktivizimi i pajisjes ka skaduar ose është revokuar. Hyrja u ndërpre.");
  }

  const user = database.prepare(
    "SELECT user_id, display_name, role, active FROM evo_local_users WHERE user_id=?"
  ).get(session.userId);
  if (!user || !user.active) {
    sessions.delete(key);
    throw new Error("Llogaria është joaktive.");
  }
  return user;
}

module.exports = { requireActiveSession };
