"use strict";
const Database = require("better-sqlite3-multiple-ciphers");
const fs = require("node:fs");
const path = require("node:path");
const { loadOrCreateDatabaseKey } = require("./key-manager");

async function openDatabase(filePath, passphrase) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const keyFile = path.join(path.dirname(filePath), "db-key.evo");
  const key = await loadOrCreateDatabaseKey(keyFile, passphrase);
  const db = new Database(filePath);
  try {
    db.pragma("cipher='sqlcipher'");
    db.pragma(`key="x'${key}'"`);
    db.pragma("cipher_page_size=4096");
    db.pragma("kdf_iter=256000");
    // SQLite3 Multiple Ciphers exposes the active cipher through PRAGMA cipher;
    // cipher_version is SQLCipher-specific and is not a reliable probe here.
    const activeCipher = db.pragma("cipher", { simple: true });
    if (String(activeCipher || "").toLowerCase() !== "sqlcipher") {
      throw new Error("SQLCipher nuk është aktiv; refuzohet databaza e pambrojtur.");
    }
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
