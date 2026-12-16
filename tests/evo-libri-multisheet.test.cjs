"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const app = fs.readFileSync(path.join(process.cwd(), "assets/app.js"), "utf8");
const start = app.indexOf("function evoParseRealizedQuantity");
const end = app.indexOf("function evoSetWordCellText", start);
assert.notEqual(start, -1, "EVO quantity parser must exist");
assert.notEqual(end, -1, "EVO Libri Ndërtimor parser boundary must exist");

const parserSource = app.slice(start, end);
const sandbox = { module: { exports: {} } };
vm.runInNewContext(parserSource + "\nmodule.exports = { evoReadKolaudimRows };", sandbox);
const { evoReadKolaudimRows } = sandbox.module.exports;

function workbookFromSheets(sheets) {
  const SheetNames = Object.keys(sheets);
  const Sheets = Object.fromEntries(
    SheetNames.map((name) => [name, { "!ref": "A1:J2", rows: sheets[name] }])
  );
  return {
    SheetNames,
    Sheets
  };
}

const XLSX = {
  utils: {
    sheet_to_json(sheet) {
      return sheet.rows;
    }
  }
};

function positionRow(code, description, quantity = 100) {
  const row = [];
  row[2] = code;
  row[3] = description;
  row[4] = "m";
  row[8] = quantity;
  row[9] = quantity;
  return row;
}

test("reads all 100 populated workbook sheets and preserves sheet/row traceability", () => {
  const sheets = {};
  for (let i = 1; i <= 100; i += 1) {
    const name = "Fleta " + String(i).padStart(3, "0");
    sheets[name] = [positionRow("1." + i, "Pozicioni " + i)];
  }

  const result = evoReadKolaudimRows(workbookFromSheets(sheets), XLSX);

  assert.equal(result.sheetNames.length, 100);
  assert.equal(result.items.length, 100);
  assert.equal(result.issues.length, 0);
  assert.equal(result.items[0].sourceSheet, "Fleta 001");
  assert.equal(result.items[0].sourceRow, 1);
  assert.equal(result.items[99].sourceSheet, "Fleta 100");
  assert.equal(result.items[99].sourceRow, 1);
});

test("flags the same position repeated across sheets instead of silently double-counting", () => {
  const sheets = {
    "Fleta 001": [positionRow("4.2", "Shtrirje kabllo")],
    "Fleta 002": [positionRow("4.2", "Shtrirje kabllo")]
  };

  const result = evoReadKolaudimRows(workbookFromSheets(sheets), XLSX);

  assert.equal(result.items.length, 2);
  assert.equal(result.issues.length, 1);
  assert.match(result.issues[0], /fletën 'Fleta 002', rreshti 1/);
  assert.match(result.issues[0], /përsëritet në projekt/);
});

test("ignores empty workbook sheets without !ref and keeps zero-quantity rows out", () => {
  const workbook = workbookFromSheets({
    "Fleta me punë": [positionRow("2.1", "Punë e realizuar", 12)],
    "Fleta bosh": []
  });
  workbook.Sheets["Fleta bosh"]["!ref"] = undefined;

  const result = evoReadKolaudimRows(workbook, XLSX);

  assert.equal(result.sheetNames.length, 1);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].quantity, 12);
});
