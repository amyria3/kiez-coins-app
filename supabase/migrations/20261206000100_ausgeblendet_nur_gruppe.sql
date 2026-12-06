-- Ausgeblendete Angaben eines Schaufensters (Regel-Dokument S6, S7a, Daria 02.12.2026): Sie sieht die Gruppe. Steht
-- das Schaufenster auf „Etwas exklusiver“ oder „Konspirativ“, auch angenommene Follower:innen bzw. Eingeladene.
-- Bei „Demokratisch“ kann jede:r ohne Anfrage folgen; bis hierher sah damit jede:r, die oder der auf „Folgen“ tippte,
-- auch ausgeblendete Adresse, Mail, Telefon und Links. Jetzt bekommen bei „Demokratisch“ nur Mitglieder alles, alle
-- anderen die Angaben ohne das Ausgeblendete (showcase_card_strip). Der Teilen-Link der Karte bleibt, wie er ist (K4).
-- Gefunden beim Hinweis „Du siehst …, weil …“ (Daria, 03.12.2026).

create or replace function public.showcase_private(p_showcase uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when public.is_showcase_member(s.id) then public.showcase_private_full(s.id) || jsonb_build_object(
      'card_only', to_jsonb(s.card_only), 'card_only_links', to_jsonb(s.card_only_links), 'card_key', s.card_key)
    when s.visibility <> 'public' and public.is_showcase_follower(s.id) then public.showcase_private_full(s.id)
    else public.showcase_card_strip(public.showcase_private_full(s.id), s.card_only, s.card_only_links)
  end
  from public.showcases s where s.id = p_showcase;
$$;
revoke all on function public.showcase_private(uuid) from public, anon;
grant execute on function public.showcase_private(uuid) to authenticated;

create or replace function public.showcase_details(p_showcase uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when public.is_showcase_member(s.id) then public.showcase_details_full(s.id)
    when s.visibility <> 'public' and public.is_showcase_follower(s.id) then public.showcase_details_full(s.id)
    else public.showcase_card_strip(public.showcase_details_full(s.id), s.card_only, s.card_only_links)
  end
  from public.showcases s where s.id = p_showcase;
$$;
revoke all on function public.showcase_details(uuid) from public, anon;
grant execute on function public.showcase_details(uuid) to authenticated;
