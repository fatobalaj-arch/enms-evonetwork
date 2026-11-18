"use strict";
const Database = require("better-sqlite3-multiple-ciphers");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

function openDatabase(filePath, safeStorage) {
  const keyFile = path.join(path.dirname(filePath), "db-key.bin");
  let key;
  if (fs.existsSync(keyFile)) {
    key = safeStorage.decryptString(fs.readFileSync(keyFile));
  } else {
    key = crypto.randomBytes(32).toString("hex");
    const encrypted = safeStorage.encryptString(key);
    fs.writeFileSync(keyFile, encrypted, { mode: 0o600, flag: "wx" });
  }
  const db = new Database(filePath);
  try {
    db.pragma("cipher='sqlcipher'");
    db.pragma(`key="x'${key}'"`);
    db.pragma("cipher_page_size=4096");
    db.pragma("kdf_iter=256000");
    const probe = db.prepare("PRAGMA cipher_version").get();
    if (!probe || !Object.values(probe).some(Boolean)) throw new Error("SQLCipher nuk u verifikua; refuzohet databaza e pambrojtur.");
    db.pragma("foreign_keys = ON");
    db.pragma("journal_mode = WAL");
    db.pragma("synchronous = FULL");
    db.exec(fs.readFileSync(path.join(__dirname, "..", "db", "001_local_first_foundation.sql"), "utf8"));
    return db;
  } catch (error) {
    try { db.close(); } catch {}
    throw error;
  }
}
function closeDatabase(db) {
  try { db.pragma("wal_checkpoint(TRUNCATE)"); } finally { db.close(); }
}
module.exports = { openDatabase, closeDatabase };
