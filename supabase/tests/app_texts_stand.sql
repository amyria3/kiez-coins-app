-- Prüft app_texts_stand (Migration 20261228000500_app_texts_stand, 28.12.2026). Bricht mit „FAIL: …“ ab.
-- Läuft in einer Transaktion und wird am Ende zurückgerollt.
begin;
do $$
declare
  v jsonb;
  v_stand text;
begin
  insert into public.app_texts (original, text) values
    ('Test gleich  ', 'Test   gleich'),
    ('Test geändert', 'Test anders'),
    ('Test übersetzt', 'Test übersetzt');
  update public.app_texts set en = 'Test translated' where original = 'Test übersetzt';

  v := public.app_texts_stand(null);
  v_stand := v->>'stand';
  if v_stand is null or v->'zeilen' is null then raise exception 'FAIL: ohne Stand keine Zeilen'; end if;
  if exists (select 1 from jsonb_array_elements(v->'zeilen') z where z->>'original' = 'Test gleich  ') then
    raise exception 'FAIL: Text ohne Abweichung (nur Leerraum) geliefert';
  end if;
  if not exists (select 1 from jsonb_array_elements(v->'zeilen') z where z->>'original' = 'Test geändert' and z->>'text' = 'Test anders') then
    raise exception 'FAIL: geänderter Text fehlt';
  end if;
  if not exists (select 1 from jsonb_array_elements(v->'zeilen') z
                  where z->>'original' = 'Test übersetzt' and z->>'en' = 'Test translated' and not z ? 'text') then
    raise exception 'FAIL: Übersetzung fehlt oder deutscher Text ohne Abweichung dabei';
  end if;
  if exists (select 1 from jsonb_array_elements(v->'zeilen') z where z ? 'ort') then
    raise exception 'FAIL: Spalte ort geliefert';
  end if;

  -- Bekannter Stand: nur die Kennung
  v := public.app_texts_stand(v_stand);
  if v ? 'zeilen' or v->>'stand' <> v_stand then raise exception 'FAIL: bekannter Stand liefert Zeilen'; end if;

  -- Löschen ändert den Stand
  delete from public.app_texts where original = 'Test gleich  ';
  if public.app_texts_stand(v_stand)->>'stand' = v_stand then raise exception 'FAIL: Löschen ändert den Stand nicht'; end if;

  -- Gäste dürfen lesen
  set local role anon;
  perform public.app_texts_stand(null);
  reset role;
end $$;
rollback;
