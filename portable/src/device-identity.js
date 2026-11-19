"use strict";
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");

function deriveDeviceId(machineGuid) {
  const normalized = String(machineGuid || "").trim().replace(/[{}]/g, "").toLowerCase();
  if (!/^[0-9a-f-]{32,36}$/.test(normalized)) throw new Error("Windows MachineGuid mungon ose ka format të pavlefshëm.");
  const digest = crypto.createHash("sha256").update("EVO-PORTABLE-DEVICE-V1:" + normalized, "utf8").digest("hex").slice(0, 32);
  return "EVO-" + digest.toUpperCase();
}

function getWindowsDeviceId() {
  if (process.platform !== "win32") throw new Error("Identiteti i pajisjes mbështetet vetëm në Windows 10/11.");
  let output;
  try {
    output = execFileSync("reg.exe", [
      "query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"
    ], { encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 5000 });
  } catch {
    throw new Error("Nuk u lexua Windows MachineGuid. Aktivizimi ndalet për të mos pranuar një pajisje të paidentifikuar.");
  }
  const match = output.match(/MachineGuid\\s+REG_SZ\\s+([0-9a-f-]{32,36})/i);
  if (!match) throw new Error("Windows MachineGuid nuk u gjet në regjistër.");
  return deriveDeviceId(match[1]);
}

module.exports = { deriveDeviceId, getWindowsDeviceId };
