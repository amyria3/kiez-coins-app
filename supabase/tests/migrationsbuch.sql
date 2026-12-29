-- Prüft Migration 20261229003000_migrationsbuch (Maria Arkadieff, 2026-12-29): Das Buch gibt es, Gäste und
-- angemeldete Konten kommen nicht heran. Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird zurückgerollt.
begin;
do $$ begin
  if to_regclass('migrationen.eingespielt') is null then raise exception 'FAIL: Buch fehlt'; end if;
  if has_schema_privilege('anon', 'migrationen', 'usage') or has_schema_privilege('authenticated', 'migrationen', 'usage') then
    raise exception 'FAIL: Gäste oder Konten sehen das Schema';
  end if;
  if has_table_privilege('authenticated', 'migrationen.eingespielt', 'select') then
    raise exception 'FAIL: Konten lesen das Buch';
  end if;
end $$;
insert into migrationen.eingespielt (datei, sha256) values ('20990101000000_probe.sql', repeat('a', 64));
do $$ begin
  begin
    insert into migrationen.eingespielt (datei, sha256) values ('20990101000000_probe.sql', repeat('b', 64));
    raise exception 'FAIL: dieselbe Datei zweimal eingetragen';
  exception when unique_violation then null;
  end;
end $$;
rollback;
