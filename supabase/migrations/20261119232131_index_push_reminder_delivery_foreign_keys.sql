create index if not exists push_reminder_deliveries_subscription_id_idx
  on public.push_reminder_deliveries (subscription_id);
create index if not exists push_reminder_deliveries_user_id_idx
  on public.push_reminder_deliveries (user_id);