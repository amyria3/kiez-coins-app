-- Texte sparsam laden (28.12.2026).
--
-- Bisher holte die App bei jedem Start und jeder Rückkehr in den Vordergrund `select * from app_texts`. Das waren
-- wegen der Zeilengrenze der API nur die ersten 1.000 von 2.792 Zeilen (289 kB, gepackt 44 kB), samt Spalte `ort`.
-- Gebraucht werden nur Zeilen, die vom Code abweichen: geänderte deutsche Fassung oder eine Übersetzung. Und von den
-- 20 geänderten Texten kamen 10 nie an, weil sie hinter der Zeilengrenze lagen.
--
-- `app_texts_stand(bekannt)` liefert den Stand der Tabelle als kurze Kennung. Kennt die App diesen Stand schon,
-- kommt nur die Kennung zurück (unter 100 Bytes). Sonst dazu alle abweichenden Zeilen, ohne `ort`.
-- Die Kennung ist der letzte Änderungszeitpunkt und die Zahl der Zeilen: Ändern setzt `updated_at`
-- (Trigger app_texts_touch), Anlegen setzt ihn per Standardwert, Löschen ändert die Zahl.
--
-- Ältere App-Fassungen lesen die Tabelle weiter direkt; an der Tabelle ändert sich nichts.

create or replace function public.app_texts_stand(bekannt text default null)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with stand as (
    select coalesce(max(updated_at)::text, '') || '/' || count(*) as kennung from public.app_texts
  ),
  -- Leerraum wie normalizeText in src/data/texts.ts zusammenfassen
  t as (
    select original,
           nullif(btrim(regexp_replace(text, '\s+', ' ', 'g')), '') as de,
           btrim(regexp_replace(original, '\s+', ' ', 'g')) as schluessel,
           text, en, fr, uk, ru, ar, he
      from public.app_texts
  )
  select case
    when bekannt is not distinct from stand.kennung then jsonb_build_object('stand', stand.kennung)
    else jsonb_build_object(
      'stand', stand.kennung,
      'zeilen', coalesce((
        select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                 'original', t.original,
                 'text', case when t.de is distinct from t.schluessel then t.text end,
                 'en', nullif(btrim(t.en), ''), 'fr', nullif(btrim(t.fr), ''), 'uk', nullif(btrim(t.uk), ''),
                 'ru', nullif(btrim(t.ru), ''), 'ar', nullif(btrim(t.ar), ''), 'he', nullif(btrim(t.he), '')
               )) order by t.original)
          from t
         where (t.de is not null and t.de <> t.schluessel)
            or nullif(btrim(t.en), '') is not null or nullif(btrim(t.fr), '') is not null
            or nullif(btrim(t.uk), '') is not null or nullif(btrim(t.ru), '') is not null
            or nullif(btrim(t.ar), '') is not null or nullif(btrim(t.he), '') is not null
      ), '[]'::jsonb))
  end
  from stand;
$$;

revoke all on function public.app_texts_stand(text) from public;
grant execute on function public.app_texts_stand(text) to anon, authenticated;

-- Notbremse Gäste (Notaus): Texte bleiben auch dann lesbar, jetzt auch über die neue Funktion.
-- Sonst unverändert gegenüber 20261207000100_notaus.
create or replace function public.notaus_pruefen()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_path text;
  v_role text;
  v_name text;
  v_grund text;
begin
  begin
    -- Schneller Ausstieg im Normalfall
    if not exists (select 1 from public.notaus where abgeschaltet) then
      return;
    end if;
    v_path := coalesce(current_setting('request.path', true), '');
    v_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', 'anon');
    select n.name, n.grund into v_name, v_grund
      from public.notaus n
     where n.abgeschaltet
       and (v_path = any (n.pfade)
            or (n.key = 'gaeste' and v_role = 'anon'
                and v_path not in ('/app_texts', '/rpc/app_texts_stand', '/rpc/app_release', '/rpc/notaus_aus', '/notaus')))
     limit 1;
  exception when others then
    -- Die Prüfung selbst darf nie die ganze App sperren
    return;
  end;
  if v_name is not null then
    raise sqlstate 'PT503' using
      message = v_name || ' ist vorübergehend abgeschaltet.' || coalesce(' ' || nullif(trim(v_grund), ''), ''),
      hint = 'notaus';
  end if;
end;
$function$;
