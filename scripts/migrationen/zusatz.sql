-- Kopie aus dem Doku-Repo (scripts/sicherung/zusatz.sql, 2026-12-23), für die Testdatenbank von .github/workflows/migrationen.yml.
-- Was der Schema-Abzug der Supabase-CLI auslässt, weil es an Tabellen in auth und storage hängt:
-- eigene Trigger (z. B. on_auth_user_created legt zu jedem Konto das Profil an) und die Richtlinien für Dateien.
-- Ausgabe sind Befehle zum Wiederanlegen; zurueckspielen.sh führt sie nach dem Schema aus.
-- Leerer Suchpfad, damit pg_get_triggerdef die Funktionen mit Schema nennt (ergibt eine Leerzeile in der Ausgabe).
select set_config('search_path', '', false);
select format('drop trigger if exists %I on %I.%I;', t.tgname, n.nspname, c.relname) || E'\n' || pg_get_triggerdef(t.oid) || ';'
  from pg_trigger t
  join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
  join pg_proc p on p.oid = t.tgfoid join pg_namespace pn on pn.oid = p.pronamespace
 where not t.tgisinternal and n.nspname in ('auth', 'storage') and pn.nspname not in ('auth', 'storage')
union all
select format('drop policy if exists %I on %I.%I;', policyname, schemaname, tablename) || E'\n' ||
       format('create policy %I on %I.%I as %s for %s to %s', policyname, schemaname, tablename, permissive, cmd,
              (select string_agg(case when r = 'public' then 'public' else quote_ident(r) end, ', ') from unnest(roles) r))
       || coalesce(' using (' || qual || ')', '') || coalesce(' with check (' || with_check || ')', '') || ';'
  from pg_policies
 where schemaname in ('auth', 'storage')
-- Nur für die Testdatenbank (2026-12-30): Die frische lokale Supabase gibt jeder neu angelegten Funktion in public
-- automatisch execute an anon und authenticated. Hat live eine Migration das entzogen (z. B.
-- routine_feed_group_entries), stellt der Abzug es nicht wieder her, und der Test dazu scheitert. Darum hier entziehen,
-- was live fehlt.
union all
select format('revoke execute on function %s from %s;', p.oid::regprocedure, r)
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  cross join unnest(array['anon', 'authenticated']) r
 where n.nspname = 'public' and p.prokind = 'f' and not has_function_privilege(r, p.oid, 'execute')
-- Dasselbe für Tabellen und Sichten (z. B. routine_day ohne Rechte für anon)
union all
select format('revoke %s on table %s from %s;', a, c.oid::regclass, r)
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['anon', 'authenticated']) r
  cross join unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']) a
 where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p', 'f') and not has_table_privilege(r, c.oid, a);
-- Das Entziehen auf Tabellenebene nimmt auch Rechte an einzelnen Spalten (z. B. profiles). Darum danach, in eigener
-- Abfrage, die Spaltenrechte von live wieder vergeben.
select format('grant %s (%s) on table %s to %s;', p, string_agg(quote_ident(a.attname), ', ' order by a.attnum), a.attrelid::regclass, r)
  from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['anon', 'authenticated']) r
  cross join unnest(array['select', 'insert', 'update', 'references']) p
 where n.nspname = 'public' and a.attnum > 0 and not a.attisdropped and a.attacl is not null
   and has_column_privilege(r, a.attrelid, a.attnum, p) and not has_table_privilege(r, a.attrelid, p)
 group by a.attrelid, r, p;
-- Die Speicher-Ordner (storage.buckets) sind Einstellungen, keine Daten von Personen. Der Abzug ohne Zeilen lässt sie
-- aus; Tests, die Dateien anlegen (fotos_privat, termin_anhaenge), brauchen sie.
select format('insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values (%L, %L, %L, %s, %L) on conflict (id) do nothing;',
              id, name, public, coalesce(file_size_limit::text, 'null'), allowed_mime_types)
  from storage.buckets;
-- Die Schalter des Notaus (public.notaus) sind Einstellungen, keine Daten von Personen; ihre Zeilen legen Migrationen
-- an, der Abzug ohne Zeilen lässt sie aus. Test notaus.sql braucht sie. Alle eingeschaltet, ohne Grund.
select format('insert into public.notaus (key, name, beschreibung, pfade) values (%L, %L, %L, %L) on conflict (key) do nothing;',
              key, name, beschreibung, pfade)
  from public.notaus;
