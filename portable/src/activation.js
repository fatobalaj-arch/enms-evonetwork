"use strict";
const crypto = require("node:crypto");

function canonicalPayload(payload) {
  return Buffer.from(JSON.stringify(payload), "utf8");
}

function verifyActivationBundle(bundle, publicKeyPem, now = new Date()) {
  if (!publicKeyPem) throw new Error("Çelësi publik i aktivizimit nuk është konfiguruar.");
  if (!bundle || typeof bundle !== "object" || !bundle.payload || typeof bundle.signature !== "string") {
    throw new Error("Paketa e aktivizimit ka format të pavlefshëm.");
  }
  const payload = bundle.payload;
  if (payload.format !== "evo-activation-v1" || !Array.isArray(payload.users) || !payload.device_id ||
      !payload.activation_id || !payload.activation_bundle_id || !payload.issued_at) {
    throw new Error("Paketa e aktivizimit nuk i plotëson fushat e kërkuara.");
  }
  let valid = false;
  try {
    valid = crypto.verify(null, canonicalPayload(payload), publicKeyPem, Buffer.from(bundle.signature, "base64"));
  } catch {
    valid = false;
  }
  if (!valid) throw new Error("Nënshkrimi i paketës nuk është valid. Aktivizimi u refuzua.");
  const nowMs = now.getTime();
  const issued = Date.parse(payload.issued_at);
  const expires = payload.expires_at ? Date.parse(payload.expires_at) : null;
  if (!Number.isFinite(issued) || issued > nowMs + 5 * 60 * 1000) throw new Error("Data e lëshimit të aktivizimit është e pavlefshme.");
  if (expires !== null && (!Number.isFinite(expires) || expires <= nowMs)) throw new Error("Paketa e aktivizimit ka skaduar.");
  if (payload.users.length < 1 || payload.users.length > 100) throw new Error("Numri i përdoruesve në paketë është jashtë kufijve.");
  const seen = new Set();
  const seenIds = new Set();
  const seenEmails = new Set();
  for (const user of payload.users) {
    if (!user || typeof user.user_id !== "string" || typeof user.login_name !== "string" ||
        typeof user.display_name !== "string" || !["admin", "worker"].includes(user.role) ||
        typeof user.password_hash !== "string" || !user.password_hash.startsWith("$argon2id$")) {
      throw new Error("Paketa përmban llogari me të dhëna të pavlefshme.");
    }
    const login = user.login_name.trim().toLocaleLowerCase();
    const userId = user.user_id.trim();
    const email = typeof user.email === "string" ? user.email.trim().toLocaleLowerCase() : "";
    if (!login || login.length > 120 || seen.has(login)) throw new Error("Paketa përmban emra hyrjeje të dyfishtë, bosh ose tepër të gjatë.");
    if (!userId || userId.length > 128 || seenIds.has(userId)) throw new Error("Paketa përmban ID përdoruesi të dyfishta ose të pavlefshme.");
    if (email && (email.length > 254 || seenEmails.has(email))) throw new Error("Paketa përmban email të dyfishta ose të pavlefshme.");
    if (user.display_name.trim().length < 1 || user.display_name.trim().length > 160) throw new Error("Paketa përmban emër të pavlefshëm.");
    seen.add(login);
    seenIds.add(userId);
    if (email) seenEmails.add(email);
  }
  return payload;
}

function getDeviceActivation(db, deviceId) {
  if (typeof deviceId !== "string" || !deviceId.trim()) throw new Error("ID e pajisjes nuk është i vlefshëm.");
  return db.prepare("SELECT device_id, activation_id, expires_at, revoked_at FROM evo_device_activation WHERE device_id=?").get(deviceId);
}

function importActivationBundle(db, bundle, publicKeyPem, now = new Date()) {
  const payload = verifyActivationBundle(bundle, publicKeyPem, now);
  const timestamp = now.toISOString();
  const apply = db.transaction(() => {
    const existing = db.prepare("SELECT activation_id FROM evo_device_activation WHERE device_id = ?").get(payload.device_id);
    if (existing && existing.activation_id !== payload.activation_id) {
      throw new Error("Kjo pajisje ka tashmë një aktivizim tjetër. Kërko riaktivizim nga administratori.");
    }
    // A renewed signed package is authoritative for this device: omitted accounts are revoked.
    db.prepare("UPDATE evo_local_users SET active=0, updated_at=?").run(timestamp);
    const insertUser = db.prepare(`
      INSERT INTO evo_local_users
        (user_id, cloud_user_id, login_name, email, display_name, role, password_hash, active,
         credential_version, created_at, updated_at)
      VALUES (@user_id, @cloud_user_id, @login_name, @email, @display_name, @role, @password_hash, 1,
              @credential_version, @created_at, @updated_at)
      ON CONFLICT(user_id) DO UPDATE SET
        login_name=excluded.login_name, email=excluded.email, display_name=excluded.display_name,
        role=excluded.role, password_hash=excluded.password_hash, active=1,
        credential_version=excluded.credential_version, updated_at=excluded.updated_at
    `);
    for (const user of payload.users) {
      insertUser.run({
        user_id: user.user_id, cloud_user_id: user.cloud_user_id || null,
        login_name: user.login_name.trim(), email: user.email || null,
        display_name: user.display_name.trim(), role: user.role,
        password_hash: user.password_hash, credential_version: Number.isInteger(user.credential_version) ? user.credential_version : 1,
        created_at: user.created_at || timestamp, updated_at: timestamp
      });
    }
    db.prepare(`
      INSERT INTO evo_device_activation
        (device_id, activation_id, activation_bundle_id, activated_at, expires_at, revoked_at, device_label)
      VALUES (?, ?, ?, ?, ?, NULL, ?)
      ON CONFLICT(device_id) DO UPDATE SET
        activation_id=excluded.activation_id, activation_bundle_id=excluded.activation_bundle_id,
        activated_at=excluded.activated_at, expires_at=excluded.expires_at,
        revoked_at=NULL, device_label=excluded.device_label
    `).run(payload.device_id, payload.activation_id, payload.activation_bundle_id, timestamp,
      payload.expires_at || null, String(payload.device_label || "EVO device").slice(0, 100));
    db.prepare("INSERT INTO evo_local_meta(key,value,updated_at) VALUES('activation_status','active',?) ON CONFLICT(key) DO UPDATE SET value='active',updated_at=excluded.updated_at").run(timestamp);
  });
  apply();
  return { activated: true, usersImported: payload.users.length, expiresAt: payload.expires_at || null };
}

module.exports = { verifyActivationBundle, importActivationBundle, getDeviceActivation };
