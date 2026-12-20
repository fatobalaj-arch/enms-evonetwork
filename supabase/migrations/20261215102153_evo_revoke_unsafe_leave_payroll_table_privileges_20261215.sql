
REVOKE TRUNCATE, REFERENCES, TRIGGER
ON TABLE
  public.evo_annual_leave_holidays,
  public.evo_annual_leave_requests,
  public.evo_annual_leave_settings,
  public.evo_worker_payroll_closeouts
FROM anon, authenticated;
