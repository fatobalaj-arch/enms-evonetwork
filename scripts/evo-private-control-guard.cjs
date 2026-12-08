"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const browserFiles = [
  "index.html",
  "public-sw.js",
  "assets/app.js",
  "assets/evo-core-panel.js",
  "assets/evo-report-intelligence.js"
];

const forbiddenClientPatterns = [
  /SUPABASE_SERVICE_ROLE_KEY/,
  /SUPABASE_SECRET_KEY/,
  /service_role\s*[:=]/i,
  /sb_secret_[A-Za-z0-9_-]{12,}/
];

let failures = 0;
for (const relative of browserFiles) {
  const file = path.join(root, relative);
  if (!fs.existsSync(file)) continue;
  const source = fs.readFileSync(file, "utf8");
  for (const pattern of forbiddenClientPatterns) {
    if (pattern.test(source)) {
      console.error("SECURITY GUARD: server secret pattern found in browser file:", relative, pattern);
      failures++;
    }
  }
}

const corePath = path.join(root, "api/evo-core.js");
if (!fs.existsSync(corePath)) {
  console.error("SECURITY GUARD: api/evo-core.js is missing.");
  failures++;
} else {
  const core = fs.readFileSync(corePath, "utf8");
  const methodGate = /if\s*\(req\.method\s*!==\s*["']GET["']\)/;
  const authCheck = core.indexOf(".auth.getUser(token)");
  const serviceClient = core.indexOf("createClient(url, serviceKey");
  if (!methodGate.test(core)) {
    console.error("SECURITY GUARD: EVO CORE must remain GET-only.");
    failures++;
  }
  if (authCheck < 0 || serviceClient < 0 || authCheck > serviceClient) {
    console.error("SECURITY GUARD: EVO CORE must validate the bearer token before creating its service-role client.");
    failures++;
  }
  if (/\.from\([^)]*\)\s*\.(insert|update|upsert|delete)\s*\(/s.test(core)) {
    console.error("SECURITY GUARD: EVO CORE must remain read-only.");
    failures++;
  }
}

if (failures) {
  console.error("EVO PRIVATE CONTROL: failed with", failures, "security finding(s).");
  process.exit(1);
}
console.log("EVO PRIVATE CONTROL: browser-secret scan and EVO CORE read-only guard passed.");
