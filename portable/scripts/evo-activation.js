#!/usr/bin/env node
"use strict";

// Offline EVO activation authority. Keep the private key outside the repository
// and distribute only the matching public key with the desktop application.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const argon2 = require("argon2");

function usage() {
  process.stderr.write(
    "Përdorimi:\n" +
    "  node scripts/evo-activation.js keygen <private.pem> <public.pem>\n" +
    "  node scripts/evo-activation.js issue <private.pem> <users.json> <output.evoactivation> <device-id> <activation-id> [expires-ISO]\n"
  );
  process.exit(2);
}
function readJson(file) { return JSON.parse(fs.readFileSync(file, "utf8")); }
function writePrivate(file, data) {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, data, { mode: 0o600, flag: "wx" });
}
async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === "keygen") {
    if (args.length !== 2) usage();
    const [privatePath, publicPath] = args;
    const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519", {
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" }
    });
    writePrivate(privatePath, privateKey);
    try { writePrivate(publicPath, publicKey); }
    catch (error) { fs.unlinkSync(privatePath); throw error; }
    process.stdout.write("U krijuan çelësat Ed25519. Ruaje çelësin PRIVAT jashtë repository-t.\n");
    return;
  }
  if (command === "issue") {
    if (args.length < 5 || args.length > 6) usage();
    const [privatePath, usersPath, outputPath, deviceId, activationId, expiresAt] = args;
    if (!deviceId.trim() || deviceId.length > 128 || !activationId.trim() || activationId.length > 128) {
      throw new Error("device-id dhe activation-id kërkohen dhe duhet të jenë maksimumi 128 karaktere.");
    }
    if (expiresAt && (!Number.isFinite(Date.parse(expiresAt)) || new Date(expiresAt).toISOString() !== expiresAt)) {
      throw new Error("expires-ISO duhet të jetë datë ISO 8601 e vlefshme, p.sh. 2027-12-31T23:59:59.000Z.");
    }
    const usersInput = readJson(usersPath);
    if (!Array.isArray(usersInput) || usersInput.length < 1 || usersInput.length > 100) {
      throw new Error("users.json duhet të jetë listë me 1–100 përdorues.");
    }
    const seen = new Set();
    const seenIds = new Set();
    const seenEmails = new Set();
    const users = [];
    for (const item of usersInput) {
      const login = String(item.login_name || "").trim();
      const display = String(item.display_name || "").trim();
      const password = String(item.password || "");
      const role = item.role;
      if (!login || !display || password.length < 12 || !["admin", "worker"].includes(role)) {
        throw new Error("Çdo përdorues kërkon login_name, display_name, fjalëkalim së paku 12 karaktere dhe role admin/worker.");
      }
      const key = login.toLocaleLowerCase();
      const userId = String(item.user_id || crypto.randomUUID()).trim();
      const email = String(item.email || "").trim();
      const emailKey = email.toLocaleLowerCase();
      if (seen.has(key)) throw new Error("Emër hyrjeje i përsëritur: " + login);
      if (!userId || userId.length > 128 || seenIds.has(userId)) throw new Error("ID përdoruesi e përsëritur ose e pavlefshme: " + userId);
      if (email && (email.length > 254 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) || seenEmails.has(emailKey))) {
        throw new Error("Email i pavlefshëm ose i përsëritur: " + email);
      }
      seen.add(key);
      seenIds.add(userId);
      if (email) seenEmails.add(emailKey);
      const passwordHash = await argon2.hash(password, {
        type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1
      });
      users.push({
        user_id: userId,
        cloud_user_id: item.cloud_user_id || null,
        login_name: login,
        email: email || null,
        display_name: display,
        role,
        password_hash: passwordHash,
        credential_version: Number.isInteger(item.credential_version) ? item.credential_version : 1,
        created_at: new Date().toISOString()
      });
    }
    const issuedAt = new Date().toISOString();
    const payload = {
      format: "evo-activation-v1",
      device_id: deviceId,
      activation_id: activationId,
      activation_bundle_id: crypto.randomUUID(),
      issued_at: issuedAt,
      ...(expiresAt ? { expires_at: new Date(expiresAt).toISOString() } : {}),
      device_label: "EVO Portable",
      users
    };
    const canonical = Buffer.from(JSON.stringify(payload), "utf8");
    const privateKey = fs.readFileSync(privatePath, "utf8");
    const signature = crypto.sign(null, canonical, privateKey).toString("base64");
    const bundle = JSON.stringify({ payload, signature }, null, 2) + "\n";
    fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
    fs.writeFileSync(outputPath, bundle, { mode: 0o600, flag: "wx" });
    process.stdout.write("Paketa e aktivizimit u krijua: " + outputPath + "\n");
    process.stdout.write("Përdorues: " + users.length + ". Ruaje paketën dhe fshije users.json me fjalëkalimet e përkohshme.\n");
    return;
  }
  usage();
}
main().catch(error => { process.stderr.write("Gabim: " + error.message + "\n"); process.exit(1); });
