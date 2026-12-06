"use strict";
const assert = require("node:assert/strict");
const { normalizeText, normalizeUnit, isInterventionDescription, isGenericInterventionProject, matchProjectsFromReport, analyzeWorkLine, findDuplicateLines } = require("../lib/evo-intelligence.cjs");
const reportIntel = require("../assets/evo-report-intelligence.js");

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
  { id: "flet12", name: "1-12 fije (31.1)", category: "Punët ndërtimore dhe profesionale", unit: "metër", contract_item_id: "contract-31.1", contract_item_code: "31.1", is_active: true },
  { id: "pull12", name: "1-12 fije (29.1)", category: "Punët ndërtimore dhe profesionale", unit: "metër", contract_item_id: "contract-29.1", contract_item_code: "29.1", is_active: true },
  { id: "blow12", name: "1-12 fije (30.1)", category: "Punët ndërtimore dhe profesionale", unit: "metër", contract_item_id: "contract-30.1", contract_item_code: "30.1", is_active: true },
  { id: "lay24", name: "24-60 fije (31.2)", category: "Punët ndërtimore dhe profesionale", unit: "metër", contract_item_id: "contract-31.2", contract_item_code: "31.2", is_active: true },
  { id: "lay72", name: "72-144 fije (31.3)", category: "Punët ndërtimore dhe profesionale", unit: "metër", contract_item_id: "contract-31.3", contract_item_code: "31.3", is_active: true },
  { id: "fdb", name: "Montimi i kutive shpërndarëse dhe xhuntave", category: "Punët ndërtimore dhe profesionale", unit: "copë", contract_item_id: "contract-40", contract_item_code: "40.0", is_active: true },
  { id: "splice", name: "Spllajsimi i fijeve", category: "Punët ndërtimore dhe profesionale", unit: "fije", contract_item_id: "contract-41", contract_item_code: "41.0", is_active: true }
];
const reportPrices = new Map([["flet12", 0.16], ["pull12", 0.26], ["blow12", 0.16], ["lay24", 0.21], ["lay72", 0.32], ["fdb", 2.10], ["splice", 1.16]]);
const parsedReport = reportIntel.parse(
  "Sot kemi shtrirë 1800m FLET 12 fije, 58 fundore, 5 fije spais, 1 xhunt 24f, montuar 5 FDB dhe 12 kapse FLAT",
  reportPositions, reportPrices
);
assert.equal(parsedReport.length, 6);
const cableLine = parsedReport.find(x => x.matched_position_id === "flet12");
assert.equal(cableLine.quantity, 1800);
assert.equal(cableLine.item_type, "work");
assert.equal(cableLine.approved_unit_price, 0.16);
assert.equal(cableLine.contract_item_code, "31.1");
const fundoreLine = parsedReport.find(x => /fundore/i.test(x.item_name));
assert.equal(fundoreLine.quantity, 58);
assert.equal(fundoreLine.item_type, "material");
assert.equal(fundoreLine.approved_unit_price, null);
const spliceLine = parsedReport.find(x => x.matched_position_id === "splice");
assert.equal(spliceLine.quantity, 5);
assert.equal(spliceLine.unit, "fije");
assert.equal(spliceLine.approved_unit_price, 1.16);
const jointLine = parsedReport.find(x => /xhunt/i.test(x.item_name));
const fdbLine = parsedReport.find(x => /fdb/i.test(x.item_name));
assert.equal(jointLine.matched_position_id, "fdb");
assert.equal(jointLine.quantity, 1);
assert.equal(jointLine.approved_unit_price, 2.10);
assert.equal(fdbLine.matched_position_id, "fdb");
assert.equal(fdbLine.quantity, 5);
const kapseLine = parsedReport.find(x => /kapse/i.test(x.item_name));
assert.equal(kapseLine.item_type, "material");
assert.equal(kapseLine.approved_unit_price, null);
assert.equal(reportIntel.parse("200m FLET 12f shtrirë", reportPositions, reportPrices)[0].contract_item_code, "31.1");
assert.equal(reportIntel.parse("200m FLET 12f futur në gyp", reportPositions, reportPrices)[0].contract_item_code, "29.1");
assert.equal(reportIntel.parse("200m FLET 12f fryrje", reportPositions, reportPrices)[0].contract_item_code, "30.1");
assert.equal(reportIntel.parse("200m FLET 12f", reportPositions, reportPrices)[0].match_status, "needs_review");
assert.equal(reportIntel.parse("200m kabllo pa pozicion të lidhur", [], new Map())[0].match_status, "needs_review");
assert.equal(reportIntel.parse("58 K.O.", reportPositions, reportPrices)[0].item_type, "material");
assert.equal(reportIntel.parse("100000001m FLET 12f shtrirë", reportPositions, reportPrices).length, 0);
assert.equal(reportIntel.parse("200m FLET 12f shtrirjen", reportPositions, reportPrices)[0].contract_item_code, "31.1");
assert.equal(reportIntel.parse("200m Indoor 24f shtrirë", reportPositions, reportPrices)[0].contract_item_code, "31.2");
assert.equal(reportIntel.parse("200m ADSS 72f shtrirë", reportPositions, reportPrices)[0].contract_item_code, "31.3");

console.log("PASS EVO intelligence engine tests");
