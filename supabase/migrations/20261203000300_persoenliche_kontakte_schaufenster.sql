-- Persönlich verborgene Kontaktangaben bleiben auf der öffentlichen Schaufensterseite verborgen (Daria, 2026-12-03).
-- Ein mit dem Schlüssel geteilter Kartenlink darf sie weiter zeigen: public_team_card gibt Personenkontakte zurück;
-- showcase_card_fields ergänzt Schaufensterangaben nach erfolgreicher Schlüsselprüfung. Auf /s/<kurzname> und der vCard ohne Schlüssel
-- kommen Mail und Telefon aus public_showcase und werden hier entfernt, wenn die Gründer:in dieselbe Angabe auf
-- ihrer Personenkarte verborgen hat.
--
-- Die Zuordnung gilt für die Personenkarte der Gründer:in, wenn sie zu diesem Schaufenster gehört, denselben Schlüssel
-- wie die frühere Schaufensterkarte hat oder denselben Kontaktwert enthält. So bleiben unabhängige Geschäftskontakte
-- sichtbar, wenn sie nicht dieselbe verborgene persönliche Angabe sind.
-- Voraussetzung: 20261201001000, 20261202000300, 20261202000800. Läuft mehrfach ohne Fehler.

create or replace function public.public_showcase(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  with page as (
    select
      s.id,
      s.group_id,
      s.card_key,
      s.card_enabled,
      nullif(btrim(coalesce(f.full ->> 'email', '')), '') is not null as contact_mail,
      public.showcase_card_strip(f.full, s.card_only, s.card_only_links) as data
    from (select public.public_showcase_full(p_slug) as full) f
    join public.showcases s on s.id = (f.full ->> 'id')::uuid
  ),
  visibility as (
    select
      p.*,
      exists (
        select 1
          from public.groups g
          join public.team_cards c on c.user_id = g.founder_id
         where g.id = p.group_id
           and 'email' = any (c.hidden)
           and (
             c.card_key = p.card_key
             or (c.showcase_id = p.id and c.from_showcase)
             or (nullif(btrim(coalesce(p.data ->> 'email', '')), '') is not null
                 and lower(btrim(coalesce(c.email, ''))) = lower(btrim(p.data ->> 'email')))
           )
      ) as hide_email,
      exists (
        select 1
          from public.groups g
          join public.team_cards c on c.user_id = g.founder_id
         where g.id = p.group_id
           and 'phone' = any (c.hidden)
           and (
             c.card_key = p.card_key
             or (c.showcase_id = p.id and c.from_showcase)
             or (nullif(btrim(coalesce(p.data ->> 'phone', '')), '') is not null
                 and btrim(coalesce(c.phone, '')) = btrim(p.data ->> 'phone'))
           )
      ) as hide_phone
    from page p
  )
  select data || jsonb_build_object(
    'email', case when hide_email then 'null'::jsonb else data -> 'email' end,
    'phone', case when hide_phone then 'null'::jsonb else data -> 'phone' end,
    'contact_mail', contact_mail,
    'card_enabled', card_enabled
  )
  from visibility;
$$;
revoke all on function public.public_showcase(text) from public;
grant execute on function public.public_showcase(text) to anon, authenticated;
