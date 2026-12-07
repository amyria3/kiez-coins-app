-- Ausgeblendete Angaben eines Schaufensters sieht auf jeder Stufe nur die Gruppe (Daria, 07.12.2026: Schalter
-- „Für eingeladene Follower des Schaufensters ausblenden“ bei „Konspirativ“, „Ausgeblendetes sieht dort nur die
-- Gruppe“; der Schalter heißt je Stufe nach dem Kreis, der zuschaut, und bedeutet immer: nur Mitglieder der Gruppe).
-- Bis hierher sahen bei „Etwas exklusiver“ angenommene und bei „Konspirativ“ eingeladene Follower des Schaufensters
-- auch Ausgeblendetes (20261206000100). Jetzt bekommen alle außer Mitgliedern der Gruppe die Angaben ohne das
-- Ausgeblendete (showcase_card_strip). Wer das Schaufenster überhaupt sieht, regeln weiter can_see_showcase und die
-- Stufe; der Link zur Digitalen Visitenkarte bleibt, wie er ist (K4, showcase_card_fields).

create or replace function public.showcase_private(p_showcase uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when public.is_showcase_member(s.id) then public.showcase_private_full(s.id) || jsonb_build_object(
      'card_only', to_jsonb(s.card_only), 'card_only_links', to_jsonb(s.card_only_links), 'card_key', s.card_key)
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
    else public.showcase_card_strip(public.showcase_details_full(s.id), s.card_only, s.card_only_links)
  end
  from public.showcases s where s.id = p_showcase;
$$;
revoke all on function public.showcase_details(uuid) from public, anon;
grant execute on function public.showcase_details(uuid) to authenticated;
