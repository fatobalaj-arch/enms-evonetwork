"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { spawnSync } = require("node:child_process");

const root = process.cwd();
const files = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && entry.name.endsWith(".js")) files.push(full);
  }
}

walk(path.join(root, "api"));
files.push(path.join(root, "public-sw.js"));

for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  try {
    new vm.Script(source, { filename: path.relative(root, file) });
    process.stdout.write("OK API " + path.relative(root, file) + "\n");
  } catch (error) {
    console.error("FAIL API " + path.relative(root, file) + ": " + error.message);
    process.exitCode = 1;
  }
}

const jsonFiles = ["package.json", "manifest.json", "vercel.json"];
for (const relative of jsonFiles) {
  const full = path.join(root, relative);
  if (!fs.existsSync(full)) continue;
  try {
    JSON.parse(fs.readFileSync(full, "utf8"));
    process.stdout.write("OK JSON " + relative + "\\n");
  } catch (error) {
    console.error("FAIL JSON " + relative + ": " + error.message);
    process.exitCode = 1;
  }
}

const htmlPath = path.join(root, "index.html");
if (fs.existsSync(htmlPath)) {
  const html = fs.readFileSync(htmlPath, "utf8");
  const pattern = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  let match;
  let inlineCount = 0;

  while ((match = pattern.exec(html)) !== null) {
    const attributes = match[1] || "";
    const source = match[2] || "";
    if (/\bsrc\s*=/.test(attributes) || !source.trim()) continue;

    const type = (attributes.match(/\btype\s*=\s*["']?([^\s"'/>]+)/i) || [])[1] || "";
    const filename = "index.html inline script #" + (++inlineCount);

    if (type && !/^(text|application)\/(javascript|ecmascript)$|^module$/i.test(type)) continue;

    if (type.toLowerCase() === "module") {
      const result = spawnSync(process.execPath, ["--check", "--input-type=module"], {
        input: source,
        encoding: "utf8"
      });
      if (result.status !== 0) {
        console.error("FAIL " + filename + ": " + (result.stderr || result.stdout).trim());
        process.exitCode = 1;
      } else {
        process.stdout.write("OK " + filename + "\n");
      }
    } else {
      try {
        new Function(source);
        process.stdout.write("OK " + filename + "\n");
      } catch (error) {
        console.error("FAIL " + filename + ": " + error.message);
        process.exitCode = 1;
      }
    }
  }

  if (inlineCount === 0) {
    console.error("FAIL: no inline JavaScript blocks found in index.html");
    process.exitCode = 1;
  }
}

if (files.length === 0) {
  console.error("FAIL: no API JavaScript files found");
  process.exitCode = 1;
}

if (process.exitCode) {
  console.error("JavaScript syntax validation failed.");
} else {
  console.log("JavaScript syntax validation passed (" + files.length + " API files).");
}
