-- Digitale Visitenkarte mit Bezug: je ausgeblendeter Angabe ein Schalter „Für Mitglieder der Gruppe ‹Name› ausblenden“
-- (Daria, 07.12.2026: „Eigener Schalter je Angabe“). Standard an, wie bisher: Ausgeblendetes sehen nur die Person,
-- die Gründer:in des Schaufensters (team_cards_select) und wer den Link zur Digitalen Visitenkarte hat. Schaltet die
-- Person ihn aus, steht die Angabe in `group_shown` und alle Mitglieder der Gruppe sehen sie in der App.
-- Ohne Bezug (showcase_id null) gibt es keine Gruppe, dort bleibt `group_shown` leer.

alter table public.team_cards add column if not exists group_shown text[] not null default '{}';
alter table public.team_cards drop constraint if exists team_cards_group_shown_check;
alter table public.team_cards add constraint team_cards_group_shown_check check (group_shown <@ array['email', 'phone']::text[]);
grant select (group_shown) on public.team_cards to authenticated;

-- Nur die eigene Karte und nur mit Bezug. Angaben, die nicht ausgeblendet sind, fallen weg (sie sieht ohnehin jede:r).
create or replace function public.set_person_card_group_shown(p_card uuid, p_shown text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_row public.team_cards;
begin
  update public.team_cards c set
    group_shown = case when c.showcase_id is null then '{}'::text[] else
      array(select distinct f from unnest(coalesce(p_shown, '{}')) f where f in ('email', 'phone') and f = any (c.hidden)) end,
    updated_at = now()
   where c.id = p_card and c.user_id = (select auth.uid())
  returning * into v_row;
  if not found then
    raise exception 'Diese Karte gibt es nicht mehr. Lade die Seite neu, dann siehst Du Deine Karten.' using errcode = 'P0001', hint = 'no_card';
  end if;
  return to_jsonb(v_row);
end;
$$;
revoke all on function public.set_person_card_group_shown(uuid, text[]) from public, anon;
grant execute on function public.set_person_card_group_shown(uuid, text[]) to authenticated;

-- Wird eine Angabe wieder öffentlich, fällt sie aus `group_shown`; beim erneuten Ausblenden gilt wieder der Standard.
create or replace function public.team_cards_group_shown_clean()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.group_shown := array(select f from unnest(new.group_shown) f where f = any (new.hidden) and new.showcase_id is not null);
  return new;
end;
$$;
revoke all on function public.team_cards_group_shown_clean() from public, anon, authenticated;
drop trigger if exists team_cards_group_shown_clean on public.team_cards;
create trigger team_cards_group_shown_clean before insert or update of hidden, group_shown, showcase_id on public.team_cards
  for each row execute function public.team_cards_group_shown_clean();

-- Offene Karte in der App: Mitglieder der Gruppe bekommen zusätzlich, was in `group_shown` steht, und öffnen sie
-- auch, wenn sie nicht auffindbar ist. Gäste im Web (anon) sehen wie bisher nur Öffentliches.
create or replace function public.public_person_card_open(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'slug', c.slug, 'name', c.name, 'role', c.role, 'photo_path', c.photo_path,
    'email', case when not ('email' = any (c.hidden)) or ('email' = any (c.group_shown) and m.member) then c.email end,
    'phone', case when not ('phone' = any (c.hidden)) or ('phone' = any (c.group_shown) and m.member) then c.phone end,
    'links', to_jsonb(array(select l from unnest(c.links) l where not (l = any (c.hidden_links)))),
    'showcase_slug', s.slug, 'showcase_name', s.name)
  from public.team_cards c
  left join public.showcases s on s.id = c.showcase_id
  cross join lateral (select c.showcase_id is not null and public.is_showcase_member(c.showcase_id) as member) m
  where p_slug ~ '^[a-z0-9-]{2,60}$' and c.slug = p_slug
    -- Mitglieder der Gruppe öffnen die Karte auch, wenn sie nicht auffindbar ist („Etwas exklusiver“)
    and (public.person_card_findable(c) or (m.member and c.user_id is not null and c.enabled))
  order by c.created_at
  limit 1;
$$;
revoke all on function public.public_person_card_open(text) from public;
grant execute on function public.public_person_card_open(text) to anon, authenticated;
