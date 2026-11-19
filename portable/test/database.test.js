"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { openDatabase, closeDatabase } = require("../src/db");

test("SQLCipher database is encrypted at rest and reopens with the same passphrase", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "evo-portable-db-"));
  const file = path.join(root, "data", "evo-local.db");
  let db;
  try {
    db = await openDatabase(file, "Test-Passphrase-2026!");
    // openDatabase verifies that the persisted file header is encrypted.
    db.prepare("INSERT INTO evo_local_meta(key,value) VALUES(?,?)").run("db-test", "encrypted");
    closeDatabase(db);
    db = null;

    const header = fs.readFileSync(file).subarray(0, 16);
    assert.notEqual(header.toString("utf8"), "SQLite format 3\u0000",
      "encrypted database must not expose the SQLite plaintext header");

    await assert.rejects(
      () => openDatabase(file, "Wrong-Passphrase-2026!"),
      /pasaktë|dëmtuar|file is not a database|not a database/i
    );

    db = await openDatabase(file, "Test-Passphrase-2026!");
    assert.equal(db.prepare("SELECT value FROM evo_local_meta WHERE key=?").get("db-test").value, "encrypted");
  } finally {
    if (db) closeDatabase(db);
    fs.rmSync(root, { recursive: true, force: true });
  }
});
