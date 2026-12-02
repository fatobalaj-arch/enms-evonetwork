"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { spawnSync } = require("node:child_process");

const root = process.cwd();
const files = new Set();

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && entry.name.endsWith(".js")) files.add(full);
  }
}

walk(path.join(root, "api"));
walk(path.join(root, "assets"));
walk(path.join(root, "functions"));
walk(path.join(root, "workers"));
files.add(path.join(root, "public-sw.js"));

let failed = false;
function fail(message) {
  failed = true;
  console.error("FAIL " + message);
}
function pass(message) {
  console.log("OK " + message);
}

for (const file of [...files].sort()) {
  if (!fs.existsSync(file)) {
    fail("missing JavaScript file: " + path.relative(root, file));
    continue;
  }
  const relative = path.relative(root, file);
  const isModule = relative.startsWith("functions" + path.sep) || relative.startsWith("workers" + path.sep);
  const result = isModule
    ? spawnSync(process.execPath, ["--check", "--input-type=module"], { input: fs.readFileSync(file, "utf8"), encoding: "utf8" })
    : spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) fail(relative + ": " + (result.stderr || result.stdout).trim());
  else pass("JS " + relative);
}

for (const relative of ["package.json", "manifest.json", "vercel.json"]) {
  const full = path.join(root, relative);
  if (!fs.existsSync(full)) continue;
  try {
    JSON.parse(fs.readFileSync(full, "utf8"));
    pass("JSON " + relative);
  } catch (error) {
    fail("JSON " + relative + ": " + error.message);
  }
}

const htmlPath = path.join(root, "index.html");
if (fs.existsSync(htmlPath)) {
  const html = fs.readFileSync(htmlPath, "utf8");
  const pattern = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  let match;
  let inlineCount = 0;
  let externalCount = 0;

  while ((match = pattern.exec(html)) !== null) {
    const attributes = match[1] || "";
    const source = match[2] || "";
    const srcMatch = attributes.match(/\bsrc\s*=\s*(["'])(.*?)\1/i);
    if (srcMatch) {
      const src = srcMatch[2];
      if (/^(https?:)?\/\//i.test(src) || src.startsWith("data:")) continue;
      const localPath = path.resolve(root, "." + (src.startsWith("/") ? src : "/" + src).split(/[?#]/)[0]);
      if (!localPath.startsWith(root + path.sep) && localPath !== root) {
        fail("script path escapes repository: " + src);
        continue;
      }
      if (!fs.existsSync(localPath)) fail("missing local script referenced by index.html: " + src);
      else {
        externalCount++;
        pass("HTML script reference " + src);
      }
      continue;
    }
    if (!source.trim()) continue;
    const type = (attributes.match(/\btype\s*=\s*["']?([^\s"'/>]+)/i) || [])[1] || "";
    if (type && !/^(text|application)\/(javascript|ecmascript)$|^module$/i.test(type)) continue;
    const filename = "index.html inline script #" + (++inlineCount);
    if (type.toLowerCase() === "module") {
      const result = spawnSync(process.execPath, ["--check", "--input-type=module"], { input: source, encoding: "utf8" });
      if (result.status !== 0) fail(filename + ": " + (result.stderr || result.stdout).trim());
      else pass(filename);
    } else {
      try {
        new vm.Script(source, { filename });
        pass(filename);
      } catch (error) {
        fail(filename + ": " + error.message);
      }
    }
  }
  if (inlineCount === 0 && externalCount === 0) fail("index.html has no checked JavaScript entry point");
}

if (failed) {
  console.error("JavaScript validation failed.");
  process.exitCode = 1;
} else {
  console.log("JavaScript validation passed (" + files.size + " local JS files).");
}
