-- Notaus für drei Abfragen mit Personenbezug (Daria, 2026-12-09; Befund 6 der Bestandsaufnahme Sicherheit vom
-- 2026-12-08). Regel: Ein Häkchen steht für eine Funktion, wie man sie in der App sieht, und sperrt genau das, was in
-- seiner Beschreibung steht.
--
-- 1. Angaben im Schaufenster (showcase_private, showcase_details) gehören zu „Öffentliche Schaufenster“. Dessen
--    Beschreibung sagt: „Mitglieder sehen ihr Schaufenster weiter.“ Deshalb sperrt nicht der Pfad, sondern die
--    Abfrage selbst: Nicht-Mitglieder bekommen bei gesetztem Häkchen dieselbe Meldung (PT503) wie bei jedem Notaus,
--    Mitglieder der Gruppe alles wie bisher. Was wer sieht, bleibt sonst unverändert (20261207000700).
-- 2. Neue Zeile „Einladungen in Gruppen“: Vorschau per Code (group_invite_preview) und Beitritt per Code, Link oder
--    QR-Code (join_group). Startet an, wie jede Zeile.
-- 3. Deckname (login_email_for_handle) bleibt ohne eigene Zeile: Ohne ihn kann sich niemand ohne Mail anmelden.
--    Für den Ernstfall sperrt ihn „Alles ohne Anmeldung“ (gaeste) schon heute.
-- Läuft auch mehrfach ohne Fehler.

-- Sperrt die laufende Abfrage mit derselben Meldung wie notaus_pruefen, wenn die Funktion abgeschaltet ist
create or replace function public.notaus_halt(p_key text)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  v_name text;
  v_grund text;
begin
  select n.name, n.grund into v_name, v_grund from public.notaus n where n.key = p_key and n.abgeschaltet;
  if v_name is not null then
    raise sqlstate 'PT503' using
      message = v_name || ' ist vorübergehend abgeschaltet.' || coalesce(' ' || nullif(trim(v_grund), ''), ''),
      hint = 'notaus';
  end if;
end;
$$;
revoke all on function public.notaus_halt(text) from public, anon, authenticated;

create or replace function public.showcase_private(p_showcase uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  if public.is_showcase_member(p_showcase) then
    select public.showcase_private_full(s.id) || jsonb_build_object(
             'card_only', to_jsonb(s.card_only), 'card_only_links', to_jsonb(s.card_only_links), 'card_key', s.card_key)
      into v from public.showcases s where s.id = p_showcase;
    return v;
  end if;
  perform public.notaus_halt('schaufenster_oeffentlich');
  select public.showcase_card_strip(public.showcase_private_full(s.id), s.card_only, s.card_only_links)
    into v from public.showcases s where s.id = p_showcase;
  return v;
end;
$$;
revoke all on function public.showcase_private(uuid) from public, anon;
grant execute on function public.showcase_private(uuid) to authenticated;

create or replace function public.showcase_details(p_showcase uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  if public.is_showcase_member(p_showcase) then
    return public.showcase_details_full(p_showcase);
  end if;
  perform public.notaus_halt('schaufenster_oeffentlich');
  select public.showcase_card_strip(public.showcase_details_full(s.id), s.card_only, s.card_only_links)
    into v from public.showcases s where s.id = p_showcase;
  return v;
end;
$$;
revoke all on function public.showcase_details(uuid) from public, anon;
grant execute on function public.showcase_details(uuid) to authenticated;

do $$
begin
  if to_regclass('public.notaus') is null then return; end if;
  update public.notaus
     set beschreibung = 'Schaufenster für Gäste und Nicht-Mitglieder: Seite kiezcoins.de/s/…, Suche, Sitemap, Mail der Karte, Angaben im Schaufenster in der App. Mitglieder der Gruppe sehen ihr Schaufenster weiter.'
   where key = 'schaufenster_oeffentlich';
  insert into public.notaus (key, name, beschreibung, pfade) values
    ('gruppen_einladungen', 'Einladungen in Gruppen',
     'Per Einladungscode, Link oder QR-Code einer Gruppe beitreten, und die Vorschau mit dem Namen der Gruppe. Wer schon Mitglied ist, merkt nichts.',
     '{/rpc/group_invite_preview,/rpc/join_group}')
  on conflict (key) do update set name = excluded.name, beschreibung = excluded.beschreibung,
    pfade = array(select distinct p from unnest(public.notaus.pfade || excluded.pfade) p);
end $$;
