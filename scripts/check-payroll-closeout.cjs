"use strict";
const fs = require("node:fs");
const app = fs.readFileSync("assets/app.js", "utf8");
const migration = fs.readFileSync("supabase/migration_archive/2026-12-21/20261213120000_evo_monthly_payroll_closeout.sql", "utf8");
const checks = [
 ["admin UI reads closeout state", app.includes('db.from("evo_worker_payroll_closeouts")')],
 ["admin UI calls finalization RPC", app.includes('db.rpc("evo_finalize_monthly_payroll"')],
 ["UI confirms before finalizing", app.includes("A i ke shpërndarë të gjitha pagat")],
 ["UI blocks closeout until all salaries are fully paid", app.includes("monthRows.every(x=>Number(x.paid_amount)>=Number(x.total_amount))")],
 ["closed month is shown as immutable history", app.includes("Muaji u përfundua")],
 ["closed month form is hidden", app.includes('closedForm.closest(".card").style.display="none"')],
 ["payroll form handlers are guarded", /const payrollForm=\$\("fw"\);\s*if\(payrollForm\)\s*\{/.test(app)],
 ["closeout table has unique month", /payroll_month date not null unique/.test(migration)],
 ["closeout RPC checks admin role", /if v_admin is null or not private\.is_admin\(\)/.test(migration)],
 ["closeout RPC locks monthly payroll rows", /for update;/i.test(migration)],
 ["payroll writes and closeout share a month advisory lock", (migration.match(/pg_advisory_xact_lock/g)||[]).length >= 2],
 ["closeout requires every salary to be paid first", /paid_amount < total_amount/.test(migration)],
 ["closeout preserves actual payment amounts", /'paid_amount', paid_amount/.test(migration)],
 ["closed payroll rows are guarded against mutation", /before insert or update or delete on public\.evo_worker_payroll/.test(migration)],
 ["RPC is not executable by anon/public", /revoke all on function public\.evo_finalize_monthly_payroll\(date,date,text\) from public, anon/.test(migration)]
];
let failed=0;
for(const [name,ok] of checks){console.log(`${ok?"PASS":"FAIL"} ${name}`);if(!ok)failed++;}
if(failed)process.exitCode=1;
