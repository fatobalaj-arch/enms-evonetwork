"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { loadOrCreateDatabaseKey } = require("../src/key-manager");

test("database key can be unlocked from a copied USB key envelope on another path", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "evo-key-test-"));
  const pcA = path.join(root, "pc-a");
  const usbCopy = path.join(root, "usb-copy");
  fs.mkdirSync(pcA); fs.mkdirSync(usbCopy);
  const keyA = path.join(pcA, "db-key.evo");
  const first = await loadOrCreateDatabaseKey(keyA, "Fjalekalim-i-forte-2026!");
  fs.copyFileSync(keyA, path.join(usbCopy, "db-key.evo"));
  const second = await loadOrCreateDatabaseKey(path.join(usbCopy, "db-key.evo"), "Fjalekalim-i-forte-2026!");
  assert.equal(second, first);
  assert.throws(() => loadOrCreateDatabaseKey(path.join(usbCopy, "db-key.evo"), "Fjalekalim-i-gabuar"), { message: /i pasaktë/ });
  fs.rmSync(root, { recursive: true, force: true });
});

test("database key refuses a weak passphrase", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "evo-key-test-"));
  await assert.rejects(loadOrCreateDatabaseKey(path.join(root, "db-key.evo"), "short"), /së paku 12/);
  fs.rmSync(root, { recursive: true, force: true });
});
