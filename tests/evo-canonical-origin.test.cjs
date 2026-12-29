"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const config = JSON.parse(fs.readFileSync("vercel.json", "utf8"));
const rule = (config.redirects || []).find(item =>
  item.source === "/:path*" &&
  item.has?.some(condition =>
    condition.type === "host" &&
    condition.value === "enms-evonetwork.vercel.app"
  )
);

test("legacy EVO Vercel hostname permanently redirects to the canonical Production origin", () => {
  assert.ok(rule, "legacy host redirect must exist");
  assert.equal(rule.destination, "https://evonetwork.vercel.app/:path*");
  assert.equal(rule.permanent, true);
});
