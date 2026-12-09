-- Gekoppelte Mail und Telefonnummer auch bei „Konspirativ“ (Maria Arkadieff, 2026-12-09, Karte „Sollen bei
-- Konspirativ eingeladene Follower gekoppelte Angaben auch sehen?“: „Ja, wie bei Etwas exklusiver“).
--
-- Hat die Gründer:in Mail oder Telefon auf ihrer Personenkarte ausgeblendet und steht dieselbe Angabe im Schaufenster,
-- bleibt sie seit 20261209001000 überall verborgen. Seit 20261209001100 entscheidet bei „Etwas exklusiver“ für
-- angenommene Follower der Schalter im Schaufenster. Dasselbe gilt jetzt bei „Konspirativ“ für eingeladene Follower
-- (showcase_guests, status 'accepted', wie bei „Etwas exklusiver“): Ist der Schalter „Sichtbar auch für eingeladene
-- Follower des Schaufensters“ an, sehen sie die Angabe, überall, wo sie angemeldet sind.
--
-- Nur showcase_private ändert sich: Bei „Konspirativ“ gibt es keine Digitale Visitenkarte, keinen Link und keine
-- öffentliche Seite. Alles andere bleibt wie in 20261209001100.
--
-- Läuft mehrfach ohne Fehler.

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
  select case
           when s.visibility in ('invite', 'hidden') and exists (
             select 1 from public.showcase_guests gu
              where gu.showcase_id = s.id and gu.user_id = (select auth.uid()) and gu.status = 'accepted')
             then public.showcase_card_strip(public.showcase_private_full(s.id), s.card_only, s.card_only_links)
           else public.showcase_founder_hides(s.id, public.showcase_card_strip(public.showcase_private_full(s.id), s.card_only, s.card_only_links))
         end
    into v from public.showcases s where s.id = p_showcase;
  return v;
end;
$$;
revoke all on function public.showcase_private(uuid) from public, anon;
grant execute on function public.showcase_private(uuid) to authenticated;
