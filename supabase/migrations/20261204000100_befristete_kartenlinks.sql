-- Private Kartenlinks sind ab Erstellung 24 Stunden gültig. Alte dauerhafte Schlüssel laufen aus;
-- sie verweisen danach nur noch auf die öffentliche Karte.

create table if not exists public.card_share_links (
  token text primary key check (token ~ '^[0-9a-f]{64}$'),
  team_card_id uuid references public.team_cards(id) on delete cascade,
  showcase_id uuid references public.showcases(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint card_share_links_one_target check (num_nonnulls(team_card_id, showcase_id) = 1)
);
alter table public.card_share_links enable row level security;
revoke all on public.card_share_links from public, anon, authenticated;
grant select on public.card_share_links to service_role;

create index if not exists card_share_links_expiry_idx on public.card_share_links(expires_at);

create or replace function public.create_card_share_link(p_card uuid default null, p_showcase uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := (select auth.uid());
  v_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_expires timestamptz := now() + interval '24 hours';
begin
  if v_owner is null or num_nonnulls(p_card, p_showcase) <> 1 then
    raise exception 'Melde Dich an und wähle genau eine Karte.' using errcode = 'P0001';
  end if;
  if p_card is not null then
    if not exists (
      select 1 from public.team_cards c
       where c.id = p_card and c.user_id = v_owner and c.enabled
         and (c.showcase_id is null or exists (
           select 1 from public.showcases s where s.id = c.showcase_id
             and s.visibility = 'public' and public.showcase_online(s.id)
         ))
    ) then
      raise exception 'Diese Karte kannst nur Du teilen, solange sie aktiv ist.' using errcode = 'P0001';
    end if;
    insert into public.card_share_links(token, team_card_id, owner_id, expires_at)
      values (v_token, p_card, v_owner, v_expires);
  else
    if not exists (
      select 1 from public.showcases s join public.groups g on g.id = s.group_id
       where s.id = p_showcase and g.founder_id = v_owner and s.card_enabled
         and s.visibility = 'public' and public.showcase_online(s.id)
    ) then
      raise exception 'Nur die Eigentümerin kann diese öffentliche Karte teilen.' using errcode = 'P0001';
    end if;
    insert into public.card_share_links(token, showcase_id, owner_id, expires_at)
      values (v_token, p_showcase, v_owner, v_expires);
  end if;
  return jsonb_build_object('token', v_token, 'expires_at', v_expires);
end;
$$;
revoke all on function public.create_card_share_link(uuid, uuid) from public, anon;
grant execute on function public.create_card_share_link(uuid, uuid) to authenticated;

-- Ein 64-stelliger Freigabeschlüssel ist privat und befristet. Alte 16-stellige dauerhafte Kartenschlüssel
-- liefern nur noch den öffentlichen Rückweg, niemals mehr die privaten Kontaktdaten.
create or replace function public.public_team_card(p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when l.token is not null and l.expires_at > now() and c.enabled
         and (c.showcase_id is null or (s.visibility = 'public' and public.showcase_online(s.id)))
      then jsonb_build_object('card', jsonb_build_object(
        'id', c.id, 'slug', c.slug, 'showcase_slug', coalesce(s.slug, target.slug), 'card_key', l.token,
        'name', c.name, 'role', c.role, 'photo_path', c.photo_path,
        'email', c.email, 'phone', c.phone, 'links', to_jsonb(c.links)))
    when c.id is not null or target.id is not null then jsonb_build_object(
      'expired', true, 'public_slug', coalesce(c.slug, target.slug), 'showcase_slug', coalesce(s.slug, target.slug))
    else null
  end
  from (select p_key as token) input
  left join public.card_share_links l on l.token = input.token
  left join public.team_cards c on c.id = l.team_card_id or c.card_key = input.token
  left join public.showcases s on s.id = c.showcase_id
  left join public.showcases target on target.id = l.showcase_id
  where input.token ~ '^[0-9a-f]{16}$' or input.token ~ '^[0-9a-f]{64}$'
  limit 1;
$$;
revoke all on function public.public_team_card(text) from public;
grant execute on function public.public_team_card(text) to anon, authenticated, service_role;

create or replace function public.showcase_card_fields(p_slug text, p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'address', s.address, 'lat', s.lat, 'lng', s.lng, 'email', s.email, 'phone', s.phone,
    'links', to_jsonb(s.links), 'website', s.website, 'card_key', l.token
  )
  from public.showcases s
  join public.card_share_links l on l.token = p_key and l.expires_at > now()
  where s.slug = lower(p_slug) and public.showcase_online(s.id)
    and s.visibility = 'public' and s.card_enabled
    and (l.showcase_id = s.id or exists (
      select 1 from public.team_cards c where c.id = l.team_card_id and c.showcase_id = s.id and c.enabled
    ));
$$;
revoke all on function public.showcase_card_fields(text, text) from public;
grant execute on function public.showcase_card_fields(text, text) to anon, authenticated, service_role;
