-- Supabase exposes the public schema through its Data API (PostgREST). Seismo never uses that API — the app
-- talks to Postgres directly — so turn on Row Level Security with no policies: the Data API can then read
-- nothing, while the app (connecting as the table owner) is unaffected.
-- Run in the Supabase SQL editor after every `db push` (new tables start without RLS).
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;
