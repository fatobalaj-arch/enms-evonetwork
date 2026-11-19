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
    // Configure the cipher before applying the raw 256-bit database key.
    // The library's key(Buffer) API avoids SQL string quoting and applies the key directly.
    db.pragma("cipher='sqlcipher'");
    db.pragma("cipher_page_size=4096");
    db.pragma("kdf_iter=256000");
    db.key(Buffer.from(key, "hex"));
    db.pragma("foreign_keys = ON");
    db.pragma("journal_mode = WAL");
    db.pragma("synchronous = FULL");
    db.exec(fs.readFileSync(path.join(__dirname, "..", "db", "001_local_first_foundation.sql"), "utf8"));
    // Confirm the on-disk file is not a plaintext SQLite database.
    db.pragma("wal_checkpoint(TRUNCATE)");
    const header = fs.readFileSync(filePath).subarray(0, 16);
    if (header.toString("utf8") === "SQLite format 3\\u0000") {
      throw new Error("Databaza nuk është e enkriptuar; hapja refuzohet.");
    }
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
