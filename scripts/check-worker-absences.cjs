"use strict";
const fs = require("node:fs");
const sql = fs.readFileSync("supabase/migrations/20261220225030_evo_worker_absence_tracking.sql", "utf8");
const app = fs.readFileSync("assets/app.js", "utf8");
const checks = [
  ["absence rate is fixed at EUR 50", /deduction_amount numeric\(14,2\) not null default 50\.00 check \(deduction_amount = 50\.00\)/.test(sql)],
  ["only unjustified absences are accepted", /absence_type text not null default 'unjustified' check \(absence_type = 'unjustified'\)/.test(sql)],
  ["one active absence per worker per date", /unique index if not exists evo_worker_absences_one_active_day_idx[\s\S]*?where is_voided = false/i.test(sql)],
  ["absence rows retain who recorded and voided them", /created_by uuid not null references public\.profiles\(id\)[\s\S]*?voided_by uuid references public\.profiles\(id\)[\s\S]*?voided_at timestamptz/i.test(sql)],
  ["payroll has a separate absence deduction", /add column if not exists absence_deduction numeric\(14,2\) not null default 0/i.test(sql)],
  ["net payroll total subtracts absence deductions", /set expression as \([\s\S]*?deductions - absence_deduction/i.test(sql)],
  ["paid amount cannot exceed net payroll", /check \(paid_amount <= greatest\(0::numeric, base_amount \+ additions - deductions - absence_deduction\)\)/i.test(sql)],
  ["absence writes require active admin", /public\.evo_record_worker_absence[\s\S]*?if v_admin is null or not private\.is_admin\(\)/i.test(sql)],
  ["voiding an absence requires active admin", /public\.evo_void_worker_absence[\s\S]*?if v_admin is null or not private\.is_admin\(\)/i.test(sql)],
  ["active worker predicate matches null-as-active profile convention", /is_active is distinct from false/i.test(sql)],
  ["future absence dates are rejected", /p_absence_date > \(now\(\) at time zone 'Europe\/Belgrade'\)::date/i.test(sql)],
  ["archived months are protected from absence changes", /evo_guard_worker_absence_month[\s\S]*?evo_worker_absence_monthly_closeouts[\s\S]*?Ky muaj i mungesave është arkivuar/i.test(sql)],
  ["monthly archive stores immutable snapshots", /snapshot jsonb not null[\s\S]*?evo_guard_worker_absence_archive[\s\S]*?before update or delete/i.test(sql)],
  ["archive retains voided correction history", /\x27is_voided\x27, is_voided[\s\S]*?\x27void_note\x27, void_note/i.test(sql)],
  ["absence deduction is synced into existing payroll rows", /evo_sync_worker_absence_deduction[\s\S]*?update public\.evo_worker_payroll/i.test(sql)],
  ["payroll rows created later also calculate absence deduction", /evo_apply_worker_absence_deduction[\s\S]*?before insert or update on public\.evo_worker_payroll/i.test(sql)],
  ["automatic archive uses Kosovo local date", /now\(\) at time zone 'Europe\/Belgrade'/i.test(sql)],
  ["automatic archive catches up from the fifth onward", /extract\(day from v_today\) < 5/i.test(sql)],
  ["manual archive is blocked before the fifth", /Arkivimi mujor bëhet nga data 05/i.test(sql)],
  ["payroll generated-column statistics are refreshed", /ANALYZE public\.evo_worker_payroll/i.test(sql)],
  ["monthly archive cron is scheduled daily", /cron\.schedule\([\s\S]*?'evo-worker-absence-monthly-archive'[\s\S]*?'5 0 \* \* \*'/i.test(sql)],
  ["public RPCs are not executable by anon or public", /revoke all on function public\.evo_record_worker_absence[\s\S]*?from public, anon/i.test(sql)],
  ["worker list opens the selected worker absence entry", app.includes("openWorkerAbsences") && app.includes(">Mungesat</button>")],
  ["absence navigation stays admin-only", /function openWorkerAbsences\(workerId\)[\s\S]*?if\(!admin\(\)\)return[\s\S]*?go\("finances"\)/i.test(app)],
];
let failed = 0;
for (const [name, ok] of checks) {
  process.stdout.write(`${ok ? "PASS" : "FAIL"} ${name}\n`);
  if (!ok) failed++;
}
if (failed) process.exitCode = 1;
