"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { verifyActivationBundle, getDeviceActivation } = require("../src/activation");

const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
const publicPem = publicKey.export({ type: "spki", format: "pem" });
function makeBundle(overrides = {}) {
  const payload = {
    format: "evo-activation-v1",
    device_id: "device-test-01",
    activation_id: "activation-test-01",
    activation_bundle_id: "bundle-test-01",
    issued_at: "2026-11-19T00:00:00.000Z",
    expires_at: "2027-11-19T00:00:00.000Z",
    users: [{
      user_id: "user-1", login_name: "Punetor Test", display_name: "Punetor Test",
      role: "worker", password_hash: "$argon2id$v=19$m=65536,t=3,p=1$c2FsdA$aGFzaA"
    }],
    ...overrides
  };
  const signature = crypto.sign(null, Buffer.from(JSON.stringify(payload)), privateKey).toString("base64");
  return { payload, signature };
}

test("accepts a correctly signed activation bundle", () => {
  const result = verifyActivationBundle(makeBundle(), publicPem, new Date("2026-11-19T12:00:00Z"));
  assert.equal(result.device_id, "device-test-01");
});
test("rejects a modified payload", () => {
  const bundle = makeBundle();
  bundle.payload.users[0].role = "admin";
  assert.throws(() => verifyActivationBundle(bundle, publicPem, new Date("2026-11-19T12:00:00Z")), /Nënshkrimi/);
});
test("rejects an expired activation", () => {
  const bundle = makeBundle({ expires_at: "2026-11-18T00:00:00.000Z" });
  assert.throws(() => verifyActivationBundle(bundle, publicPem, new Date("2026-11-19T12:00:00Z")), /skaduar/);
});
test("rejects duplicate login names", () => {
  const users = [
    { user_id: "1", login_name: "punetor", display_name: "A", role: "worker", password_hash: "$argon2id$hash" },
    { user_id: "2", login_name: "Punetor", display_name: "B", role: "worker", password_hash: "$argon2id$hash" }
  ];
  const bundle = makeBundle({ users });
  assert.throws(() => verifyActivationBundle(bundle, publicPem, new Date("2026-11-19T12:00:00Z")), /dyfishtë/);
});
test("rejects unsigned bundles and missing trusted key", () => {
  const bundle = makeBundle();
  bundle.signature = "invalid";
  assert.throws(() => verifyActivationBundle(bundle, publicPem, new Date("2026-11-19T12:00:00Z")), /Nënshkrimi/);
  assert.throws(() => verifyActivationBundle(makeBundle(), "", new Date("2026-11-19T12:00:00Z")), /nuk është konfiguruar/);
});

test("rejects duplicate user IDs", () => {
  const users = [
    { user_id: "same", login_name: "one", display_name: "A", role: "worker", password_hash: "$argon2id$hash" },
    { user_id: "same", login_name: "two", display_name: "B", role: "worker", password_hash: "$argon2id$hash" }
  ];
  assert.throws(() => verifyActivationBundle(makeBundle({ users }), publicPem, new Date("2026-11-19T12:00:00Z")), /ID përdoruesi/);
});
test("rejects duplicate email addresses", () => {
  const users = [
    { user_id: "1", login_name: "one", email: "same@example.com", display_name: "A", role: "worker", password_hash: "$argon2id$hash" },
    { user_id: "2", login_name: "two", email: "SAME@example.com", display_name: "B", role: "worker", password_hash: "$argon2id$hash" }
  ];
  assert.throws(() => verifyActivationBundle(makeBundle({ users }), publicPem, new Date("2026-11-19T12:00:00Z")), /email të dyfishta/);
});

test("activation lookup is scoped to the trusted device ID", () => {
  let sql;
  let args;
  const expected = { device_id: "device-current", activation_id: "activation-current" };
  const db = {
    prepare(statement) {
      sql = statement;
      return { get(...values) { args = values; return expected; } };
    }
  };
  assert.equal(getDeviceActivation(db, "device-current"), expected);
  assert.match(sql, /WHERE device_id=\?/);
  assert.deepEqual(args, ["device-current"]);
  assert.throws(() => getDeviceActivation(db, ""), /ID e pajisjes/);
});
