"use strict";
const assert = require("node:assert/strict");
const { normalizeText, normalizeUnit, analyzeWorkLine, findDuplicateLines } = require("../lib/evo-intelligence.cjs");

assert.equal(normalizeText("Kabllo INDOOR 72 Fije"), "kabllo indoor 72 fije");
assert.equal(normalizeUnit("metra"), "meter");
assert.equal(normalizeUnit("copë"), "cope");
assert.equal(normalizeUnit("cop"), normalizeUnit("copë"));
assert.equal(normalizeUnit("m"), normalizeUnit("metër"));
assert.equal(normalizeUnit("fije"), "fije");

const catalog = [
  { id: "24f", code: "31.2", name: "Indoor 24F", aliases: ["kabllo indoor 24 fije"], unit: "meter", active: true },
  { id: "72f", code: "31.3", name: "Indoor 72F", aliases: ["kabllo indoor 72 fije"], unit: "meter", active: true }
];
assert.equal(analyzeWorkLine({ description: "kabllo indoor 72 fije", unit: "m" }, catalog).match.id, "72f");
assert.equal(analyzeWorkLine({ description: "kabllo indoor 72 fije", unit: "cope" }, catalog).reason, "unit_mismatch");
assert.equal(analyzeWorkLine({ description: "indor 72", unit: "m" }, catalog).status, "review");
assert.equal(analyzeWorkLine({ description: "kabllo indoor 72 fije", unit: "m" }, catalog.slice(1)).status, "matched");
assert.equal(analyzeWorkLine({ description: "shtruam kabllo optike 1800 metra", unit: "m" }, catalog).status, "review");
assert.equal(analyzeWorkLine({ description: "kabllo indoor 72 fije", unit: "copë" }, catalog).reason, "unit_mismatch");

const duplicates = findDuplicateLines([
  { project_id: "p", worker_id: "w", report_date: "2026-12-06", description: "FLET 12F", unit: "metra" },
  { project_id: "p", worker_id: "w", report_date: "2026-12-06", description: "flet 12f", unit: "m" }
]);
assert.equal(duplicates.length, 1);
console.log("PASS EVO intelligence engine tests");
