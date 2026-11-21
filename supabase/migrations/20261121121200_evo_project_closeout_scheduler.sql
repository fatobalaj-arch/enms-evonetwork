-- Server-side scheduled refresh for independent project closeouts.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

do $$
begin
  if not exists (select 1 from vault.secrets where name='evo_closeout_cron_token') then
    perform vault.create_secret(encode(gen_random_bytes(32),'hex'),'evo_closeout_cron_token','Private token for scheduled EVO closeout worker');
  end if;
end $$;

create or replace function public.evo_validate_closeout_cron_token(p_token text)
returns boolean
language sql
stable
security definer
set search_path=''
as $$
  select p_token is not null
    and p_token=(select decrypted_secret from vault.decrypted_secrets where name='evo_closeout_cron_token' limit 1);
$$;

revoke all on function public.evo_validate_closeout_cron_token(text) from public, anon, authenticated;
grant execute on function public.evo_validate_closeout_cron_token(text) to service_role;

select cron.unschedule(jobid)
from cron.job
where jobname='evo-project-closeout-every-five-minutes';

select cron.schedule(
  'evo-project-closeout-every-five-minutes',
  '*/5 * * * *',
  $job$
    select net.http_post(
      url := 'https://nuuwdhqifawprtdcghkz.supabase.co/functions/v1/evo-project-closeout-worker',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'x-evo-closeout-token',(select decrypted_secret from vault.decrypted_secrets where name='evo_closeout_cron_token' limit 1)
      ),
      body := jsonb_build_object('source','pg_cron','requested_at',now())
    );
  $job$
);
