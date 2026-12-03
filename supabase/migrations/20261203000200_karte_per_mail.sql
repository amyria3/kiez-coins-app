-- Eigene Visitenkarte per Mail (Daria, 2026-12-03). Die Edge Function visitenkarte-mail zählt Mails jetzt auch je
-- Personenkarte; eine Karte ohne Schaufenster hat keine showcase_id. Deshalb darf showcase_id leer sein, dafür gibt es
-- card_id. Jede Zeile gehört zu einem Schaufenster oder einer Karte.
--
-- Voraussetzung: 20261117000500 (showcase_card_mails) und 20261202000300 (team_cards). Läuft auch ein zweites Mal.

alter table public.showcase_card_mails alter column showcase_id drop not null;
alter table public.showcase_card_mails add column if not exists card_id uuid references public.team_cards (id) on delete cascade;
alter table public.showcase_card_mails drop constraint if exists showcase_card_mails_owner_check;
alter table public.showcase_card_mails add constraint showcase_card_mails_owner_check check (showcase_id is not null or card_id is not null);
create index if not exists showcase_card_mails_card_idx on public.showcase_card_mails (card_id, created_at) where card_id is not null;
