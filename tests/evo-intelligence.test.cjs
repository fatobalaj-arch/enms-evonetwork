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
assert.equal(normalizeUnit("m³"), "m3");
assert.equal(normalizeUnit("m²"), "m2");
assert.equal(normalizeUnit("kg"), "kg");
assert.equal(normalizeUnit("orë"), "ore");
assert.equal(normalizeUnit("konsumatorë"), "konsumator");
assert.equal(reportIntel.normalizeUnit("m³"), "m3");
assert.equal(reportIntel.normalizeUnit("m²"), "m2");
assert.equal(reportIntel.normalizeUnit("orë"), "ore");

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
const adssWithoutMethod = reportIntel.parse("200m ADSS 72f shtrirë", reportPositions, reportPrices)[0];
assert.equal(adssWithoutMethod.contract_item_code, null);
assert.equal(adssWithoutMethod.match_status, "needs_review");

console.log("PASS EVO intelligence engine tests");


// Active contract catalogue coverage: all tested prices are copied from the current signed contract.
const contractRows = [
  ["1.0","m³",9.45],["2.0","m³",11.55],["3.0","m",12.60],["4.0","m³",19.95],["5.0","m³",16.80],
  ["6.0","m³",126],["7.0","m³",157.50],["8.0","m³",367.50],["9.0","kg",1.26],["10.0","m²",8.72],
  ["11.0","m",4.20],["12.0","copë",10.50],["13.0","copë",12.60],["14.0","m",52.50],["15.0","copë",78.75],
  ["16.0","copë",31.50],["17.0","copë",31.50],["18.0","m",5.25],["19.1","m",0.51],["19.2","m",0.51],
  ["19.3","m",0.51],["20.1","m",1.26],["20.2","m",1.26],["21.0","copë",36.75],["22.0","m³",6.30],
  ["23.1","m",0.21],["23.2","m",0.21],["23.4","m",0.21],["24.1","m",0.21],["24.2","m",0.21],
  ["25.0","copë",15.75],["26.1","m",0.26],["26.2","m",0.26],["27.1","m",0.53],["27.2","m",0.53],
  ["27.3","m",0.53],["28.0","copë",12.60],["29.1","m",0.26],["29.2","m",0.32],["29.3","m",0.37],
  ["30.1","m",0.16],["30.2","m",0.21],["30.3","m",0.32],["31.1","m",0.16],["31.2","m",0.21],
  ["31.3","m",0.32],["32.0","m",0.34],["33.1","copë",21],["33.2","copë",21],["34.1","copë",21],
  ["34.2","copë",21],["35.1","copë",52.50],["35.2","copë",52.50],["36.0","copë",10.50],["37.0","copë",4.20],
  ["38.0","copë",1.05],["39.0","copë",2.10],["40.0","copë",2.10],["41.0","fije",1.16],
  ["42.0","konsumator",21],["43.0","konsumator",18.90],["44.0","konsumator",21],["45.0","fije",0.63],
  ["46.0","m",0.07],["48.1","orë",10.50],["48.2","orë",5.25]
];
const expandedPositions = contractRows.map(([code, unit, price]) => ({
  id: "contract-" + code,
  name: "Pozicioni " + code,
  category: "Punët ndërtimore dhe profesionale",
  unit,
  contract_item_id: "item-" + code,
  contract_item_code: code,
  contract_item_unit: unit,
  is_active: true
}));
const expandedPrices = new Map(contractRows.map(([code,,price]) => ["contract-" + code, price]));
const parseContractLine = text => {
  const lines = reportIntel.parse(text, expandedPositions, expandedPrices);
  assert.equal(lines.length, 1, "expected one parsed line for: " + text);
  return lines[0];
};
assert.equal(parseContractLine("2m³ gërmim kanal kategoria 2").contract_item_code, "1.0");
assert.equal(parseContractLine("2m³ gërmim kanal kategoria 4").contract_item_code, "2.0");
assert.equal(parseContractLine("50m gërmim kanal me makinë speciale").contract_item_code, "3.0");
assert.equal(parseContractLine("2m³ rërë").contract_item_code, "4.0");
assert.equal(parseContractLine("2m³ zhavor").contract_item_code, "5.0");
assert.equal(parseContractLine("2m³ beton MB30").contract_item_code, "6.0");
assert.equal(parseContractLine("2m³ thyerje betoni").contract_item_code, "7.0");
assert.equal(parseContractLine("2m³ asfalt").contract_item_code, "8.0");
assert.equal(parseContractLine("100kg armaturë").contract_item_code, "9.0");
assert.equal(parseContractLine("50m² vendosje kubëzash").contract_item_code, "10.0");
assert.equal(parseContractLine("50m bordurë").contract_item_code, "11.0");
assert.equal(parseContractLine("10 vrima në mur tulle").contract_item_code, "12.0");
assert.equal(parseContractLine("10 vrima në beton").contract_item_code, "13.0");
assert.equal(parseContractLine("50m shpim horizontal nën rrugë PEHD Ø110").contract_item_code, "14.0");
assert.equal(parseContractLine("2 puseta prefabrikate").contract_item_code, "15.0");
assert.equal(parseContractLine("2 shtylla druri").contract_item_code, "16.0");
assert.equal(parseContractLine("2 shtylla betoni").contract_item_code, "17.0");
assert.equal(parseContractLine("100m FeZn").contract_item_code, "18.0");
assert.equal(parseContractLine("100m kanaleta plastike 1.6x1.6").contract_item_code, "19.1");
assert.equal(parseContractLine("100m kanaleta plastike 4x2.5").contract_item_code, "19.2");
assert.equal(parseContractLine("100m kanaleta plastike 4x4").contract_item_code, "19.3");
assert.equal(parseContractLine("100m profil metalik U 6.3x10").contract_item_code, "20.1");
assert.equal(parseContractLine("100m profil metalik U 6.3x13").contract_item_code, "20.2");
assert.equal(parseContractLine("2 kapak pusetë").contract_item_code, "21.0");
assert.equal(parseContractLine("2m³ transport i dheut").contract_item_code, "22.0");
assert.equal(parseContractLine("100m PEHD Ø32").contract_item_code, "23.1");
assert.equal(parseContractLine("100m PEHD Ø50").contract_item_code, "23.2");
assert.equal(parseContractLine("100m dy gypa PEHD Ø50").contract_item_code, "23.4");
assert.equal(parseContractLine("100m gyp i brinjëzuar Ø16 me kapse adekuate").contract_item_code, "24.1");
assert.equal(parseContractLine("100m gyp i brinjëzuar Ø32").contract_item_code, "24.2");
assert.equal(parseContractLine("2 puseta pastruar").contract_item_code, "25.0");
assert.equal(parseContractLine("100m test depërtueshmërie gyp Ø50").contract_item_code, "26.1");
assert.equal(parseContractLine("100m test i depërtueshmërisë së gypit Ø80").contract_item_code, "26.2");
assert.equal(parseContractLine("100m heqje kabllo optike 20x4").contract_item_code, "27.1");
assert.equal(parseContractLine("100m heqje kabllo bakri 50x4").contract_item_code, "27.2");
assert.equal(parseContractLine("100m heqje kabllo bakri 200x4").contract_item_code, "27.3");
assert.equal(parseContractLine("2 riparime suvatim muri").contract_item_code, "28.0");
assert.equal(parseContractLine("100m FLET 12f fut në gyp").contract_item_code, "29.1");
assert.equal(parseContractLine("100m FLET 48f fut në gyp").contract_item_code, "29.2");
assert.equal(parseContractLine("100m FLET 72f fut në gyp").contract_item_code, "29.3");
assert.equal(parseContractLine("100m FLET 12f fryrje").contract_item_code, "30.1");
assert.equal(parseContractLine("100m FLET 48f fryrje").contract_item_code, "30.2");
assert.equal(parseContractLine("100m FLET 72f fryrje").contract_item_code, "30.3");
assert.equal(parseContractLine("100m FLET 12f shtrirë").contract_item_code, "31.1");
assert.equal(parseContractLine("100m Indoor 24f shtrirë").contract_item_code, "31.2");
assert.equal(parseContractLine("100m Indoor 72f shtrirë").contract_item_code, "31.3");
assert.equal(parseContractLine("100m ADSS 72f shtrirë").contract_item_code, null);
assert.equal(parseContractLine("1 ODF 48 fije").contract_item_code, "33.1");
assert.equal(parseContractLine("1 ODF 72 fije").contract_item_code, "33.2");
assert.equal(parseContractLine("1 patch panel 12 fije").contract_item_code, "34.1");
assert.equal(parseContractLine("1 patch panel 24 fije").contract_item_code, "34.2");
assert.equal(parseContractLine("1 kabinet 18U").contract_item_code, "35.1");
assert.equal(parseContractLine("1 kabinet 28U").contract_item_code, "35.2");
assert.equal(parseContractLine("1 splitter").contract_item_code, "36.0");
assert.equal(parseContractLine("2 mbajtëse metalike").contract_item_code, "37.0");
assert.equal(parseContractLine("2 priza optike SC/PC").contract_item_code, "38.0");
assert.equal(parseContractLine("2 kuti degëzuese me kasetë spllajsuese").contract_item_code, "39.0");
assert.equal(parseContractLine("1 FDB").contract_item_code, "40.0");
assert.equal(parseContractLine("5 fije spais").contract_item_code, "41.0");
assert.equal(parseContractLine("72 fije spaisuar").contract_item_code, "41.0");
assert.equal(parseContractLine("72 fije spajsuar").contract_item_code, "41.0");
assert.equal(parseContractLine("72 fije splaisuar").contract_item_code, "41.0");
assert.equal(parseContractLine("3 klientë rrjet i brendshëm").contract_item_code, "42.0");
assert.equal(parseContractLine("3 klientë instalim GPON ONT").contract_item_code, "43.0");
assert.equal(parseContractLine("3 klientë drop").contract_item_code, "44.0");
assert.equal(parseContractLine("72 fije OTDR").contract_item_code, "45.0");
assert.equal(parseContractLine("100m dokumentacion teknik as-built").contract_item_code, "46.0");
assert.equal(parseContractLine("8 orë punëtor i kualifikuar").contract_item_code, "48.1");
assert.equal(parseContractLine("8 orë teknik instalues").contract_item_code, "48.2");
assert.equal(parseContractLine("2m³ rërë").contract_item_code, "4.0");
assert.equal(parseContractLine("100kg armaturë").contract_item_code, "9.0");
assert.equal(parseContractLine("50m² vendosje kubëzash").contract_item_code, "10.0");
assert.equal(parseContractLine("10 vrima në beton").contract_item_code, "13.0");
assert.equal(parseContractLine("100m FeZn").contract_item_code, "18.0");
assert.equal(parseContractLine("100m PEHD Ø32").contract_item_code, "23.1");
assert.equal(parseContractLine("100m dy gypa PEHD Ø50").contract_item_code, "23.4");
assert.equal(parseContractLine("100m gyp i brinjëzuar Ø16 me kapse adekuate").contract_item_code, "24.1");
assert.equal(parseContractLine("2 puseta pastruar").contract_item_code, "25.0");
assert.equal(parseContractLine("100m test i depërtueshmërisë së gypit Ø80").contract_item_code, "26.2");
assert.equal(parseContractLine("100m heqje kabllo bakri 200x4").contract_item_code, "27.3");
assert.equal(parseContractLine("1 ODF 48 fije").contract_item_code, "33.1");
assert.equal(parseContractLine("1 patch panel 24 fije").contract_item_code, "34.2");
assert.equal(parseContractLine("1 kabinet 28U").contract_item_code, "35.2");
assert.equal(parseContractLine("1 splitter").contract_item_code, "36.0");
assert.equal(parseContractLine("2 mbajtëse metalike").contract_item_code, "37.0");
assert.equal(parseContractLine("2 priza optike SC/PC").contract_item_code, "38.0");
assert.equal(parseContractLine("2 kuti degëzuese me kasetë spllajsuese").contract_item_code, "39.0");
assert.equal(parseContractLine("3 klientë rrjet i brendshëm").contract_item_code, "42.0");
assert.equal(parseContractLine("3 klientë instalim GPON ONT").contract_item_code, "43.0");
assert.equal(parseContractLine("3 klientë drop").contract_item_code, "44.0");
assert.equal(parseContractLine("72 fije OTDR").contract_item_code, "45.0");
assert.equal(parseContractLine("100m dokumentacion teknik as-built").contract_item_code, "46.0");
assert.equal(parseContractLine("8 orë punëtor i kualifikuar").contract_item_code, "48.1");
assert.equal(parseContractLine("8 orë teknik instalues").contract_item_code, "48.2");
const endcapSocket = parseContractLine("1 prizë fundore SC/PC");
assert.equal(endcapSocket.contract_item_code, "38.0");
assert.equal(endcapSocket.item_type, "work");
const aerialWithAnchors = parseContractLine("100m ADSS 72f shtrirë me pajisje ankoruese");
assert.equal(aerialWithAnchors.contract_item_code, "32.0");
assert.equal(aerialWithAnchors.item_type, "work");
const interventionMixed = reportIntel.parse("Sot shtrirë 180m FLET 12f, montuar 2 FDB, 24 fije spajsim, 58 fundore dhe 12 kapse FLAT", expandedPositions, expandedPrices);
assert.deepEqual(interventionMixed.filter(x => x.item_type === "work" && x.match_status === "matched").map(x => x.contract_item_code).sort(), ["31.1","40.0","41.0"]);
assert.equal(interventionMixed.filter(x => x.item_type === "material" && x.match_status === "matched").length, 2);
assert.equal(interventionMixed.filter(x => x.item_type === "material").every(x => x.approved_unit_price === null), true);
const cableAndMaterials = reportIntel.parse("100m FLET 12f shtrirë dhe 58 fundore", expandedPositions, expandedPrices);
assert.equal(cableAndMaterials.length, 2);
assert.equal(cableAndMaterials.find(x => x.contract_item_code === "31.1").item_type, "work");
assert.equal(cableAndMaterials.find(x => /fundore/i.test(x.item_name)).item_type, "material");
assert.equal(parseContractLine("58 fundore për gyp").item_type, "material");
assert.equal(parseContractLine("12 kapse FLAT për kabllo").item_type, "material");
assert.equal(parseContractLine("58 fundore të montuara").item_type, "material");
const composite = reportIntel.parse("5 FDB 12 kapse FLAT", expandedPositions, expandedPrices);
assert.equal(composite.length, 2);
assert.equal(composite.find(x => x.contract_item_code === "40.0").item_type, "work");
assert.equal(composite.find(x => /kapse/i.test(x.item_name)).item_type, "material");
assert.equal(reportIntel.parse("100m kabllo optike shtrirë pa specifikim fijesh", expandedPositions, expandedPrices)[0].match_status, "needs_review");

const materialCases = [
 ["58 fundore",[["Fundore",58]]],["fundore 58",[["Fundore",58]]],
 ["12 kapse FLAT",[["Kapse FLAT",12]]],["kapse FLAT 12",[["Kapse FLAT",12]]],
 ["150 copë fundore",[["Fundore",150]]],
 ["kapse FLAT 12, fundore 58",[["Fundore",58],["Kapse FLAT",12]]],
 ["fundore 2,5",[["Fundore",2.5]]],["fundore pa sasi",[]]
];
for(const [source,expected] of materialCases){
 const actual=extractImplementedMaterials(source).map(x=>[x.item_name,Number(x.quantity)]);
 assert.deepEqual(actual,expected,"implemented material quantity: "+source);
}
assert.ok(extractImplementedMaterials("58 fundore").every(x=>x.item_type==="material"&&x.unit==="copë"&&x.match_reason==="non_billable_implemented_material"));
console.log("PASS EVO intervention material quantity tests");


const screenshotTestedDuct = parseContractLine("Jan testuar gypat ekzistues fi 100 prej 2000m");
assert.equal(screenshotTestedDuct.contract_item_code, "26.2");
assert.equal(screenshotTestedDuct.match_status, "matched");
assert.equal(screenshotTestedDuct.quantity, 2000);
const screenshotPulledCable = parseContractLine("Jan futur ne gyp fi 100 kabllo 48 fije 2000m");
assert.equal(screenshotPulledCable.contract_item_code, "29.2");
assert.equal(screenshotPulledCable.match_status, "matched");
assert.equal(screenshotPulledCable.quantity, 2000);
const genericManhole = parseContractLine("Esht vendosur 1 puset");
assert.equal(genericManhole.match_status, "needs_review",
  "a generic manhole must not be guessed as a prefabricated contract position");
const genericDuct = parseContractLine("Esht vendos gypi fi 50 ne distanc 200m");
assert.equal(genericDuct.match_status, "needs_review",
  "a generic duct without confirmed PEHD/material specification must remain for review");

const compoundBondsteelReport = reportIntel.parse(
  "bondsteel.Jan testuar gypat egzistues fi 100 prej 2000m jan futur ne gyp fi 100 kabllo 48 fije 2000m esht vendosur 1 puset. esht ber mihja me bager ne distanc 250m. esht vendos gypi fi 50 ne distanc 200m",
  expandedPositions, expandedPrices
);
assert.equal(compoundBondsteelReport.length, 5,
  "one free-text daily report must split into five distinct operations without losing quantities");
assert.deepEqual(compoundBondsteelReport.map(line => line.quantity), [2000, 2000, 1, 250, 200]);
assert.equal(compoundBondsteelReport[0].contract_item_code, "26.2",
  "the existing 100mm duct test must map to contract position 26.2");
assert.equal(compoundBondsteelReport[1].contract_item_code, "29.2",
  "the 48-fibre cable pulled into the duct must map to contract position 29.2");
assert.equal(compoundBondsteelReport[1].quantity, 2000,
  "48 fibres are a cable descriptor, not a billable quantity; preserve the following 2000 metres");
assert.equal(compoundBondsteelReport[2].unit, "copë",
  "one manhole must remain a separate piece-count line");
assert.equal(compoundBondsteelReport[2].match_status, "needs_review",
  "a generic manhole must not be guessed as a prefabricated contract item");
assert.ok(compoundBondsteelReport.slice(2).every(line => line.match_status === "needs_review"),
  "excavation and unspecified duct material must remain for manual contract review");
