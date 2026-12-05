"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function loadBrowserModule(file, globalName) {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(file, "utf8"), sandbox, { filename: file });
  assert.ok(sandbox.window[globalName], file + " must publish " + globalName);
  return sandbox.window[globalName];
}

test("EVO entry point loads modular styles and feature helpers in dependency order", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const app = fs.readFileSync("assets/app.js", "utf8");
  assert.ok(!/<style\b/i.test(html), "index.html must not retain inline CSS blocks");
  const coreCss = html.indexOf("/assets/css/evo-core.css");
  const overridesCss = html.indexOf("/assets/css/evo-overrides.css");
  const contract = html.indexOf("/assets/modules/contract-recognition.js");
  const install = html.indexOf("/assets/modules/installation-import.js");
  const finance = html.indexOf("/assets/modules/finance-contract-tools.js");
  const gpon = html.indexOf("/assets/modules/gpon-normalization.js");
  const reportParser = html.indexOf("/assets/modules/project-report-parser.js");
  const authSession = html.indexOf("/assets/modules/auth-session.js");
  const appScript = html.indexOf("/assets/app.js");
  assert.ok(coreCss >= 0 && coreCss < overridesCss, "core CSS must load before ordered overrides");
  assert.ok(contract >= 0 && install > contract && finance > install && gpon > finance && reportParser > gpon && authSession > reportParser && appScript > authSession,
    "feature modules must load before the app core");
  assert.match(app, /window\.EvoContractRecognition\.parse/);
  assert.match(app, /window\.EvoInstallationImport/);
  assert.match(app, /window\.EvoFinanceContractTools/);
  assert.match(app, /window\.EvoGponNormalization/);
  assert.doesNotMatch(app, /function parseEvoConstructionWork\(/);
});

test("construction matcher preserves official cable position mapping", () => {
  const module = loadBrowserModule("assets/modules/contract-recognition.js", "EvoContractRecognition");
  const positions = [
    { id: "aerial", code: "32", name: "Shtrirja ajrore e kabllos", unit: "metër", category: "Punët ndërtimore dhe profesionale", is_active: true }
  ];
  const parsed = module.parse("Jan shtrir 1200m FLET 12 fije ajrore", positions);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].position_id, "aerial");
  assert.equal(parsed[0].quantity, 1200);
  assert.equal(parsed[0].unit, "metër");
});

test("installation import parser normalizes CSV customer fields", () => {
  const module = loadBrowserModule("assets/modules/installation-import.js", "EvoInstallationImport");
  const csv = module.installParseCsv('EMRI,TELEFONI\nTest Klient,044123456');
  const rows = module.installMapRecords(csv);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].customer_name, "Test Klient");
  assert.equal(rows[0].phone, "044123456");
});

test("contract workbook reader preserves official position code and unit price", () => {
  const module = loadBrowserModule("assets/modules/finance-contract-tools.js", "EvoFinanceContractTools");
  const workbook = { SheetNames: ["Kontrata"], Sheets: { Kontrata: {} } };
  const xlsx = { utils: { sheet_to_json: () => [
    ["Kodi", "Përshkrimi", "Njësia", "Çmimi"],
    ["32", "Shtrirje kabllo ajrore", "m", "0.34"]
  ] } };
  const rows = module.evoReadContractExcel(workbook, xlsx);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].item_code, "32");
  assert.equal(rows[0].unit, "m");
  assert.equal(rows[0].unit_price, 0.34);
});

test("GPON normalization keeps FLET, ADSS, FDB and accessory categories distinct", () => {
  const module = loadBrowserModule("assets/modules/gpon-normalization.js", "EvoGponNormalization");
  assert.equal(module.normalizeGponProduct({ position_name: "Kabllo optike 12F" }), "Flet 12F");
  assert.equal(module.normalizeGponProduct({ position_name: "ADSS 72F" }), "ADSS 72F");
  assert.equal(module.normalizeGponProduct({ position_name: "FDB 1x8" }), "FDB");
  assert.equal(module.normalizeGponProduct({ position_name: "Kapse FLAT" }), "PAJISJE ANKORUESE PËR FLET");
  assert.equal(module.normalizeGponUnit("copë."), "copë");
});

test("project text report parser matches cable work to official contract position", () => {
  const module = loadBrowserModule("assets/modules/project-report-parser.js", "EvoProjectReportParser");
  const contractItems = [{ id: "contract-32", item_code: "32.0", unit: "m", unit_price: 0.34 }];
  const positions = [{
    id: "position-32", name: "Shtrirje kabllo ajrore FLET 12F",
    category: "Punët ndërtimore dhe profesionale", unit: "m",
    contract_item_id: "contract-32", is_active: true
  }];
  const result = module.parse("Jan shtrir 1200m FLET 12 fije ajrore", positions, contractItems);
  assert.equal(result.parsed.length, 1);
  assert.equal(result.parsed[0].quantity, 1200);
  assert.equal(result.parsed[0].unit, "m");
  assert.equal(result.parsed[0].item_type, "work");
  assert.equal(result.parsed[0].matched_position_id, "position-32");
  assert.equal(result.parsed[0].approved_unit_price, 0.34);
  assert.equal(result.priceMap.get("position-32"), 0.34);
});

test("project text report parser never invents a contract price", () => {
  const module = loadBrowserModule("assets/modules/project-report-parser.js", "EvoProjectReportParser");
  const result = module.parse("Vendosje e një materiali të panjohur 4 copë", [], []);
  assert.equal(result.parsed[0].item_type, "unknown");
  assert.equal(result.parsed[0].match_status, "needs_review");
  assert.equal(result.parsed[0].approved_unit_price, null);
});

test("auth session transport proxies user verification with bearer token", async () => {
  const sandbox = { window: {}, Headers, Response };
  vm.runInNewContext(fs.readFileSync("assets/modules/auth-session.js", "utf8"), sandbox);
  const module = sandbox.window.EvoAuthSession;
  const calls = [];
  const fetchImpl = async (input, init) => {
    calls.push({ input, init });
    return new Response(JSON.stringify({ user: { id: "worker-1" } }), {
      status: 200, headers: { "Content-Type": "application/json" }
    });
  };
  const request = module.createEvoAuthFetch(fetchImpl);
  const missing = await request("/auth/v1/user", {});
  assert.equal(missing.status, 401);
  assert.equal(calls.length, 0);
  const response = await request("/auth/v1/user", { headers: { Authorization: "Bearer test-token" } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).id, "worker-1");
  assert.equal(calls[0].input, "/api/workers/manage");
  assert.equal(calls[0].init.headers.Authorization, "Bearer test-token");
  assert.deepEqual(JSON.parse(calls[0].init.body), { action: "verify_session" });
});

test("auth session transport passes unrelated Supabase requests through unchanged", async () => {
  const sandbox = { window: {}, Headers, Response };
  vm.runInNewContext(fs.readFileSync("assets/modules/auth-session.js", "utf8"), sandbox);
  const marker = new Response("normal request");
  const request = sandbox.window.EvoAuthSession.createEvoAuthFetch(async () => marker);
  const result = await request("/rest/v1/profiles", { method: "GET" });
  assert.equal(result, marker);
});
