-- Ersatz für das, was Supabase mitbringt: Rollen, auth, storage, cron, Realtime-Publikation.
-- Nur für einen lokalen Postgres, damit alle Migrationen und Tests ohne Supabase-Projekt laufen.
create role anon nologin; create role authenticated nologin; create role service_role nologin;
-- Supabase lässt PostgREST als authenticator anmelden; die Migration 20261207000100_notaus setzt dort pgrst.db_pre_request
create role authenticator noinherit login;
create schema auth; create schema storage; create schema cron;
create table auth.users (id uuid primary key default gen_random_uuid(), instance_id uuid, aud text, role text, email text,
  raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz, is_anonymous boolean default false);
-- Sitzungen (Migration 20261223000100_kater_schubser liest sie)
create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now(),
  updated_at timestamptz default now(), refreshed_at timestamp);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(coalesce(current_setting('request.jwt.claim.sub', true), current_setting('request.jwt.claims', true)::jsonb ->> 'sub'), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(current_setting('request.jwt.claims', true), '{}')::jsonb $$;
create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, created_at timestamptz default now(), metadata jsonb);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
create function storage.filename(name text) returns text language sql immutable as $$
  select (string_to_array(name, '/'))[array_length(string_to_array(name, '/'), 1)] $$;
create table cron.job (jobid serial primary key, jobname text, schedule text, command text);
create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job(jobname, schedule, command) values (n, s, c) returning jobid $$;
create function cron.unschedule(n text) returns boolean language sql as $$ delete from cron.job where jobname = n returning true $$;
create function cron.alter_job(job_id bigint, schedule text default null, command text default null, database text default null, username text default null, active boolean default null)
returns void language sql as $$ update cron.job set schedule = coalesce(alter_job.schedule, job.schedule), command = coalesce(alter_job.command, job.command) where jobid = job_id $$;
-- Supabase Vault (2026-11-14): Ersatz ohne Verschlüsselung, nur damit die Migrationen und Tests lokal laufen.
-- Wie bei Supabase kommen anon und authenticated nicht an das Schema vault heran.
create schema vault;
create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, description text not null default '',
  secret text not null, created_at timestamptz not null default now());
create view vault.decrypted_secrets as select id, name, description, secret, secret as decrypted_secret, created_at from vault.secrets;
create function vault.create_secret(new_secret text, new_name text default null, new_description text default '', new_key_id uuid default null)
returns uuid language sql as $$ insert into vault.secrets (secret, name, description) values (new_secret, new_name, new_description) returning id $$;
create function vault.update_secret(secret_id uuid, new_secret text default null, new_name text default null, new_description text default null, new_key_id uuid default null)
returns void language sql as $$ update vault.secrets set secret = coalesce(new_secret, secret), name = coalesce(new_name, name),
  description = coalesce(new_description, description) where id = secret_id $$;
revoke all on schema vault from public;
create publication supabase_realtime;
grant usage on schema public, auth, storage to anon, authenticated;
-- Supabase gibt neuen Tabellen in public Rechte für angemeldete Personen, auch update (2026-12-30: ohne update fielen
-- dein_tag.sql und kalender_entwuerfe.sql mit „permission denied for table reminders“; live hat authenticated update)
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;

-- pg_net (2026-11-16, Push): Ersatz, der nichts verschickt
create schema if not exists extensions;
create schema if not exists net;
create function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb, headers jsonb default '{}'::jsonb, timeout_milliseconds integer default 5000)
returns bigint language sql as $$ select 1::bigint $$;
