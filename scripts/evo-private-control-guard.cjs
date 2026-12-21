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
  if (!fs.existsSync(file)) {
    console.error("SECURITY GUARD: expected browser file is missing:", relative);
    failures++;
    continue;
  }
  const source = fs.readFileSync(file, "utf8");
  for (const pattern of forbiddenClientPatterns) {
    if (pattern.test(source)) {
      console.error("SECURITY GUARD: server secret pattern found in browser file:", relative, pattern);
      failures++;
    }
  }
}

const ownerHelperPath = path.join(root, "lib/evo-owner-auth.cjs");
if (!fs.existsSync(ownerHelperPath)) {
  console.error("SECURITY GUARD: EVO owner-auth helper is missing.");
  failures++;
} else {
  const ownerHelper = fs.readFileSync(ownerHelperPath, "utf8");
  if (!ownerHelper.includes("EVO_OWNER_USER_ID") || !ownerHelper.includes("timingSafeEqual")) {
    console.error("SECURITY GUARD: owner identity must use protected server configuration and constant-time comparison.");
    failures++;
  }
}

const ownerProtectedRoutes = [
  "api/evo-core.js",
  "lib/evo-core-operations.cjs",
  "api/reports.js",
  "api/workers/manage.js",
  "api/installations.js",
  "api/priority-tasks.js",
  "api/intervention-expenses.js",
  "api/gpon/reports.js",
  "api/director-notices.js",
  "api/report-archives.js"
];
for (const relative of ownerProtectedRoutes) {
  const file = path.join(root, relative);
  if (!fs.existsSync(file)) {
    console.error("SECURITY GUARD: owner-protected API route is missing:", relative);
    failures++;
    continue;
  }
  const source = fs.readFileSync(file, "utf8");
  if (!/requireEvoOwner\s*\(/.test(source)) {
    console.error("SECURITY GUARD: owner authorization is not enforced in:", relative);
    failures++;
  }
}

const migrationDir = path.join(root, "supabase", "migrations");
const ownerMigrationPath = path.join(migrationDir, "20261208150440_evo_private_owner_boundary_20261208.sql");
if (!fs.existsSync(ownerMigrationPath)) {
  console.error("SECURITY GUARD: owner-boundary migration is missing.");
  failures++;
} else {
  const ownerMigration = fs.readFileSync(ownerMigrationPath, "utf8");
  const migrationSql = fs.readdirSync(migrationDir)
    .filter(name => name.endsWith(".sql"))
    .sort()
    .map(name => fs.readFileSync(path.join(migrationDir, name), "utf8"))
    .join("\n");

  // The private-schema USAGE grant and the public reset wrapper were introduced
  // by separate production migrations; inspect the complete canonical baseline.
  if (!/grant usage on schema private to authenticated\s*;/i.test(migrationSql)) {
    console.error("SECURITY GUARD: authenticated callers need explicit, narrow USAGE on the private schema for invoker wrappers.");
    failures++;
  }

  const publicAdminStart = ownerMigration.indexOf("create or replace function public.is_admin()");
  const publicAdminEnd = ownerMigration.indexOf("revoke all on function public.is_admin()", publicAdminStart);
  const publicAdmin = publicAdminStart >= 0 && publicAdminEnd > publicAdminStart
    ? ownerMigration.slice(publicAdminStart, publicAdminEnd) : "";
  if (/security definer/i.test(publicAdmin) || !publicAdmin.includes("select private.is_admin();")) {
    console.error("SECURITY GUARD: public.is_admin must remain SECURITY INVOKER and delegate to the private owner gate.");
    failures++;
  }

  const resetStart = migrationSql.lastIndexOf("create or replace function public.evo_reset_work_reports(");
  const resetEnd = migrationSql.indexOf("revoke all on function public.evo_reset_work_reports(text)", resetStart);
  const resetWrapper = resetStart >= 0 && resetEnd > resetStart
    ? migrationSql.slice(resetStart, resetEnd) : "";
  if (/security definer/i.test(resetWrapper) || !resetWrapper.includes("select private.evo_reset_work_reports(p_period_label);")) {
    console.error("SECURITY GUARD: public report-reset RPC must delegate to the private owner-gated function.");
    failures++;
  }
}

const closeoutPath = path.join(root, "supabase/functions/evo-project-closeout-worker/index.ts");
if (!fs.existsSync(closeoutPath)) {
  console.error("SECURITY GUARD: project closeout Edge Function is missing.");
  failures++;
} else {
  const closeout = fs.readFileSync(closeoutPath, "utf8");
  const ownerRpc = closeout.indexOf('userDb.rpc("is_admin")');
  const callerJwtClient = closeout.indexOf('global:{headers:{Authorization:"Bearer "+bearer}}');
  const manualOwnerGate = closeout.indexOf("await isVerifiedOwner(bearer)");
  if (ownerRpc < 0 || callerJwtClient < 0 || manualOwnerGate < 0 || !closeout.includes("evo_validate_closeout_cron_token")) {
    console.error("SECURITY GUARD: manual closeout refresh must verify the caller JWT against the database owner predicate; cron-token path must remain protected.");
    failures++;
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
