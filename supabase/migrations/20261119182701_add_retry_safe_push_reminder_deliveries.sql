create table if not exists public.push_reminder_deliveries (
  reminder_date date not null,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (reminder_date, subscription_id)
);
alter table public.push_reminder_deliveries enable row level security;

