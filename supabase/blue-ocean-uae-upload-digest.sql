-- Blue Ocean Ventures · UAE services: one staff email per round of client uploads.
-- Immediate email when every requested document is in; otherwise one summary after 60 minutes without new uploads.
-- A pg_cron job calls the bov-uae-services function every 15 minutes with a private key kept in the database.
-- Safe to run more than once. Requires blue-ocean-uae-services.sql.

alter table public.bov_uae_requests add column if not exists last_upload_at timestamptz;
alter table public.bov_uae_requests add column if not exists uploads_notified_at timestamptz;

-- Private settings: no access for anon or signed-in users; read by the Edge Function (service role) only.
create table if not exists public.bov_private_settings (key text primary key, value text not null);
alter table public.bov_private_settings enable row level security;
revoke all on public.bov_private_settings from public, anon, authenticated;
grant select on public.bov_private_settings to service_role;
insert into public.bov_private_settings(key, value)
values ('uae_cron_key', md5(random()::text || clock_timestamp()::text) || md5(random()::text || clock_timestamp()::text))
on conflict (key) do nothing;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule(jobid) from cron.job where jobname = 'bov-uae-upload-digest';
select cron.schedule('bov-uae-upload-digest', '*/15 * * * *', $job$
  select net.http_post(
    url := 'https://tzpbdfbedwmawmpygwpx.supabase.co/functions/v1/bov-uae-services',
    body := '{"action":"digest"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-key', (select value from public.bov_private_settings where key = 'uae_cron_key'))
  );
$job$);

select 'Upload summary ready' as result;
