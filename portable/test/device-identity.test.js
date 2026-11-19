"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { deriveDeviceId } = require("../src/device-identity");

test("derives a stable non-reversible device identifier from MachineGuid", () => {
  const a = deriveDeviceId("12345678-1234-1234-1234-123456789abc");
  const b = deriveDeviceId("{12345678-1234-1234-1234-123456789ABC}");
  assert.equal(a, b);
  assert.match(a, /^EVO-[A-F0-9]{32}$/);
});

test("rejects empty and malformed machine identifiers", () => {
  assert.throws(() => deriveDeviceId(""), /MachineGuid/);
  assert.throws(() => deriveDeviceId("not-a-machine-id"), /MachineGuid/);
});
