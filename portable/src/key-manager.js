"use strict";
const fs = require("node:fs");
const crypto = require("node:crypto");
const argon2 = require("argon2");

const MAGIC = "EVO-DBKEY-1";
async function deriveWrappingKey(passphrase, salt) {
  if (typeof passphrase !== "string" || passphrase.length < 12 || passphrase.length > 1024) {
    throw new Error("Fjalëkalimi i databazës duhet të ketë së paku 12 karaktere.");
  }
  return argon2.hash(passphrase, {
    type: argon2.argon2id, salt, hashLength: 32,
    memoryCost: 65536, timeCost: 3, parallelism: 1, raw: true
  });
}
async function loadOrCreateDatabaseKey(keyFile, passphrase) {
  if (fs.existsSync(keyFile)) {
    const envelope = JSON.parse(fs.readFileSync(keyFile, "utf8"));
    if (envelope.magic !== MAGIC || envelope.version !== 1) throw new Error("Formati i çelësit të databazës nuk njihet.");
    const salt = Buffer.from(envelope.salt, "base64");
    const nonce = Buffer.from(envelope.nonce, "base64");
    const tag = Buffer.from(envelope.tag, "base64");
    const ciphertext = Buffer.from(envelope.ciphertext, "base64");
    if (salt.length !== 16 || nonce.length !== 12 || tag.length !== 16 || ciphertext.length !== 32) {
      throw new Error("Skedari i çelësit të databazës është dëmtuar.");
    }
    const wrappingKey = await deriveWrappingKey(passphrase, salt);
    try {
      const decipher = crypto.createDecipheriv("aes-256-gcm", wrappingKey, nonce);
      decipher.setAAD(Buffer.from(MAGIC));
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("hex");
    } catch {
      throw new Error("Fjalëkalimi i databazës është i pasaktë ose skedari është dëmtuar.");
    } finally { wrappingKey.fill(0); }
  }
  if (fs.existsSync(keyFile.replace(/db-key\.evo$/, "evo-local.db"))) {
    throw new Error("Databaza ekziston, por mungon çelësi i saj. Për siguri, nuk krijohet databazë e re mbi të dhënat ekzistuese.");
  }
  const salt = crypto.randomBytes(16);
  const nonce = crypto.randomBytes(12);
  const databaseKey = crypto.randomBytes(32);
  const wrappingKey = await deriveWrappingKey(passphrase, salt);
  try {
    const cipher = crypto.createCipheriv("aes-256-gcm", wrappingKey, nonce);
    cipher.setAAD(Buffer.from(MAGIC));
    const ciphertext = Buffer.concat([cipher.update(databaseKey), cipher.final()]);
    const envelope = {
      magic: MAGIC, version: 1, kdf: "argon2id", memory_kib: 65536,
      iterations: 3, parallelism: 1, cipher: "aes-256-gcm",
      salt: salt.toString("base64"), nonce: nonce.toString("base64"),
      tag: cipher.getAuthTag().toString("base64"), ciphertext: ciphertext.toString("base64")
    };
    fs.writeFileSync(keyFile, JSON.stringify(envelope), { mode: 0o600, flag: "wx" });
    return databaseKey.toString("hex");
  } finally { databaseKey.fill(0); wrappingKey.fill(0); }
}
module.exports = { loadOrCreateDatabaseKey };
