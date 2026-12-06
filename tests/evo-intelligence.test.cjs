"use strict";
const assert = require("node:assert/strict");
const { normalizeText, normalizeUnit, isInterventionDescription, isGenericInterventionProject, matchProjectsFromReport, analyzeWorkLine, findDuplicateLines } = require("../lib/evo-intelligence.cjs");
const reportIntel = require("../assets/evo-report-intelligence.js");
const { extractImplementedMaterials } = require("../lib/evo-intervention-materials.cjs");

assert.equal(normalizeText("Kabllo INDOOR 72 Fije"), "kabllo indoor 72 fije");
assert.equal(normalizeUnit("metra"), "meter");
assert.equal(normalizeUnit("copë"), "cope");
assert.equal(normalizeUnit("cop"), normalizeUnit("copë"));
assert.equal(normalizeUnit("m"), normalizeUnit("metër"));
assert.equal(normalizeUnit("fije"), "fije");

const projects = [
  { id: "instalimet", name: "Instalimet", location: "regjioni ferizaj", status: "active" },
  { id: "intervenimet", name: "Intervenimet", location: "Ferizaj", status: "active" },
  { id: "rahovica", name: "Rahovica", location: "Talinovci, Sazli, Papaz Softaj, Rahovica, Mirosala, Papazi", status: "active" }
];
assert.deepEqual(matchProjectsFromReport("MAS ORARI · Ferizaj · 1200m FLET 12F", projects).map(x => x.id), ["rahovica"]);
assert.deepEqual(matchProjectsFromReport("Punë në Papazi · FLET 12F", projects).map(x => x.id), ["rahovica"]);
assert.deepEqual(matchProjectsFromReport("Intervenim në Ferizaj", projects), []);
assert.deepEqual(matchProjectsFromReport("MAS ORARI · Ferizaj", projects.filter(x => x.id !== "rahovica")), []);
assert.equal(isInterventionDescription("Intervenimi: Depertimi i kabllos"), true);
assert.equal(isGenericInterventionProject(projects[1]), true);
assert.deepEqual(matchProjectsFromReport("Intervenimi: punë në Ferizaj", projects), []);
assert.deepEqual(matchProjectsFromReport("Intervenimi: punë në Papazi", projects).map(x => x.id), ["rahovica"]);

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


const reportPositions = [
  { id: "flet12", name: "FLET 12F", category: "cable", unit: "m", contract_item_id: "contract-32", is_active: true },
  { id: "fdb", name: "FDB", category: "fdb", unit: "copë", contract_item_id: "contract-40", is_active: true },
  { id: "splice", name: "Spajsim", category: "Spajsime", unit: "fije", contract_item_id: "contract-41", is_active: true },
  { id: "xhunt24", name: "XHUNT 24F", category: "joint", unit: "copë", contract_item_id: "contract-40", is_active: true },
  { id: "fundore", name: "FUNDORE", category: "Fundore", unit: "copë", contract_item_id: null, is_active: true },
  { id: "kapse", name: "KAPSE FLAT", category: "Kapse", unit: "copë", contract_item_id: null, is_active: true }
];
const reportPrices = new Map([["flet12", 0.34], ["fdb", 2.10], ["splice", 1.16], ["xhunt24", 2.10]]);
const parsedReport = reportIntel.parse(
  "Sot kemi shtrirë 1800m FLET 12 fije, 58 fundore, 5 fije spais, 1 xhunt 24f, montuar 5 FDB dhe 12 kapse FLAT",
  reportPositions, reportPrices
);
assert.equal(parsedReport.length, 6);
const byPosition = new Map(parsedReport.map(x => [x.matched_position_id, x]));
assert.equal(byPosition.get("flet12").quantity, 1800);
assert.equal(byPosition.get("flet12").item_type, "work");
assert.equal(byPosition.get("flet12").approved_unit_price, 0.34);
assert.equal(byPosition.get("fundore").quantity, 58);
assert.equal(byPosition.get("fundore").item_type, "material");
assert.equal(byPosition.get("fundore").approved_unit_price, null);
assert.equal(byPosition.get("splice").quantity, 5);
assert.equal(byPosition.get("splice").unit, "fije");
assert.equal(byPosition.get("xhunt24").quantity, 1);
assert.equal(byPosition.get("fdb").quantity, 5);
assert.equal(byPosition.get("kapse").item_type, "material");
assert.equal(reportIntel.parse("200m kabllo pa pozicion të lidhur", [], new Map())[0].match_status, "needs_review");

console.log("PASS EVO intelligence engine tests");

const materialCases = [
  ["58 fundore", [["Fundore", 58]]],
  ["fundore 58", [["Fundore", 58]]],
  ["12 kapse FLAT", [["Kapse FLAT", 12]]],
  ["kapse FLAT 12", [["Kapse FLAT", 12]]],
  ["150 copë fundore", [["Fundore", 150]]],
  ["kapse FLAT 12, fundore 58", [["Fundore", 58], ["Kapse FLAT", 12]]],
  ["fundore 2,5", [["Fundore", 2.5]]],
  ["fundore pa sasi", []]
];
for (const [source, expected] of materialCases) {
  const actual = extractImplementedMaterials(source).map(x => [x.item_name, Number(x.quantity)]);
  assert.deepEqual(actual, expected, \`implemented material quantity: \${source}\`);
}
assert.ok(extractImplementedMaterials("58 fundore").every(x => x.item_type === "material" && x.unit === "copë" && x.match_reason === "non_billable_implemented_material"));
console.log("PASS EVO intervention material quantity tests");
