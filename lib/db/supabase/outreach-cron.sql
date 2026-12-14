-- Sends due 3 Degrees sequence emails every minute by calling the app's cron endpoint.
-- Requires the pg_cron and pg_net extensions (Supabase: Database → Extensions → enable both).
-- Replace the URL and the secret (same value as CRON_SECRET in Vercel), then run in the SQL editor.
select cron.schedule(
  'seismo-outreach',
  '* * * * *',
  $$
  select net.http_post(
    url     := 'https://YOUR-APP.vercel.app/api/cron/outreach',
    headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET')
  );
  $$
);
-- To stop it:  select cron.unschedule('seismo-outreach');
