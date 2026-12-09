"use strict";

const { timingSafeEqual } = require("crypto");

function isEvoOwner(userId) {
  const expected = String(process.env.EVO_OWNER_USER_ID || "").trim().toLowerCase();
  const actual = String(userId || "").trim().toLowerCase();
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(expected) || !uuid.test(actual)) return false;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(actual, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

function requireEvoOwner(userId, res) {
  if (isEvoOwner(userId)) return true;
  res.status(403).json({
    error: process.env.EVO_OWNER_USER_ID
      ? "Ky veprim lejohet vetëm për pronarin e verifikuar të EVO-s."
      : "Kontrolli i pronarit nuk është konfiguruar në server. Veprimi u bllokua."
  });
  return false;
}

module.exports = { isEvoOwner, requireEvoOwner };
