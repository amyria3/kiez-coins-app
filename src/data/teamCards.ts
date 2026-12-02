import { supabase } from '../lib/supabase';
import { cleanCardKey } from './cardOnly.mjs';
import { errorText, photoUrl, uploadPhoto } from './remote';
import type { Showcase, TeamCardPerson } from './showcase';
import type { ImageSource } from './types';

/**
 * Eigene Digitale Visitenkarte für jede Person im Team (Daria, 2026-12-01, Migration 20261201000800). Lesen, Anlegen,
 * Ändern und Löschen der eigenen Karte, die Liste fürs Team und das Einhängen der Person in die Karte des
 * Schaufensters. Reine Regeln (Kurzname, Adressen, Angaben) stehen in data/teamCard.mjs.
 */

type Row = {
  id: string;
  slug: string;
  card_key: string;
  name: string | null;
  role: string | null;
  photo_path: string | null;
  email: string | null;
  phone: string | null;
  links: string[] | null;
  enabled?: boolean;
  from_showcase?: boolean;
  user_id?: string | null;
  showcase_slug?: string;
};

const BASE_COLUMNS = 'id, slug, card_key, name, role, photo_path, email, phone, links, enabled, user_id';
// Ohne Migration 20261202000200 fehlt die Spalte: dann ohne sie lesen, statt die Karte als fehlend zu zeigen
const COLUMNS = `${BASE_COLUMNS}, from_showcase`;

function toPerson(r: Row): TeamCardPerson {
  return {
    id: r.id,
    slug: r.slug,
    cardKey: r.card_key,
    name: r.name ?? '',
    role: r.role ?? undefined,
    photo: photoUrl(r.photo_path),
    photoPath: r.photo_path ?? undefined,
    email: r.email ?? undefined,
    phone: r.phone ?? undefined,
    links: r.links ?? [],
    enabled: r.enabled ?? true,
    fromShowcase: r.from_showcase ?? false,
  };
}

/** Die Karte des Schaufensters als Personenkarte zeigen */
export const withPerson = (s: Showcase, person: TeamCardPerson | null | undefined): Showcase => (person ? { ...s, person } : s);

/**
 * Personenkarte über ihren Schlüssel, auch ohne Anmeldung (public_team_card). `moved`: Die Karte gibt es nicht mehr
 * (Person ausgetreten, Karte gelöscht oder ausgeschaltet), weiter geht es zur Karte des Schaufensters.
 * null: falscher Schlüssel, Schaufenster nicht öffentlich oder ältere Datenbank.
 */
export async function loadTeamCardByKey(
  key: string | undefined,
): Promise<{ person: TeamCardPerson; showcaseSlug: string } | { moved: string } | null> {
  const k = cleanCardKey(key);
  if (!k) return null;
  const { data, error } = await supabase.rpc('public_team_card', { p_key: k });
  if (error || !data) return null;
  const r = data as { card?: Row & { showcase_slug: string }; moved_to?: string };
  if (r.card) return { person: toPerson(r.card), showcaseSlug: r.card.showcase_slug };
  if (r.moved_to) return { moved: r.moved_to };
  return null;
}

/** Eigene Karte bei diesem Schaufenster. null: keine; undefined: nicht ladbar (z. B. Migration fehlt). */
export async function loadOwnTeamCard(showcaseId: string, userId: string): Promise<TeamCardPerson | null | undefined> {
  const read = (columns: string) => supabase.from('team_cards').select(columns).eq('showcase_id', showcaseId).eq('user_id', userId).maybeSingle();
  let { data, error } = await read(COLUMNS);
  if (error) ({ data, error } = await read(BASE_COLUMNS));
  if (error) return undefined;
  return data ? toPerson(data as unknown as Row) : null;
}

/** Alle Karten des Teams, nur für die Gründer:in (die Datenbank zeigt sonst nur die eigene) */
export async function loadTeamCards(showcaseId: string): Promise<TeamCardPerson[]> {
  const read = (columns: string) => supabase.from('team_cards').select(columns).eq('showcase_id', showcaseId).not('user_id', 'is', null).order('name');
  let { data, error } = await read(COLUMNS);
  if (error) ({ data, error } = await read(BASE_COLUMNS));
  if (error || !data) return [];
  return (data as unknown as Row[]).map(toPerson);
}

export type TeamCardInput = {
  slug: string;
  name: string;
  role: string;
  photo?: ImageSource;
  /** Bisheriger Pfad des Fotos; bleibt, wenn kein neues gewählt ist */
  photoPath?: string;
  email: string;
  phone: string;
  links: string[];
};

const isLocal = (img?: ImageSource) =>
  !!img && typeof img === 'object' && 'uri' in img && typeof img.uri === 'string' && !img.uri.startsWith('http');

/** Eigene Karte anlegen oder ändern. Wirft mit lesbarer Meldung (Fehler der Datenbank, z. B. „Diese Adresse hat schon jemand im Team.“). */
export async function saveTeamCard(showcaseId: string, userId: string, input: TeamCardInput): Promise<TeamCardPerson> {
  let photoPath: string | null = input.photo === undefined ? null : (input.photoPath ?? null);
  if (isLocal(input.photo)) photoPath = await uploadPhoto(userId, input.photo!);
  const { data, error } = await supabase.rpc('save_team_card', {
    p_showcase: showcaseId,
    p_slug: input.slug,
    p_name: input.name,
    p_role: input.role,
    p_photo_path: photoPath,
    p_email: input.email,
    p_phone: input.phone,
    p_links: input.links,
  });
  if (error) throw new Error(errorText(error));
  return toPerson(data as Row);
}

/**
 * Angaben aus dem Schaufenster übernehmen und abgleichen, oder den Abgleich ausschalten (Migration 20261202000200).
 * Aus: Mail und Telefon des Schaufensters bleiben als eigene Angaben stehen. Wirft mit lesbarer Meldung.
 */
export async function setTeamCardFromShowcase(showcaseId: string, on: boolean): Promise<TeamCardPerson> {
  const { data, error } = await supabase.rpc('set_team_card_from_showcase', { p_showcase: showcaseId, p_on: on });
  if (error) {
    // Ohne Migration kennt die Datenbank den Schalter nicht: den Grund nennen statt „noch einmal versuchen“
    if (error.code === 'PGRST202' || /set_team_card_from_showcase/.test(error.message)) {
      throw new Error('Das Übernehmen aus dem Schaufenster ist in der Datenbank noch nicht eingerichtet (Migration 20261202000200).');
    }
    throw new Error(errorText(error));
  }
  return toPerson(data as Row);
}

/** Eigene Karte löschen. Die Angaben verschwinden, alte Links führen zur Karte des Schaufensters. */
export async function deleteTeamCard(showcaseId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_team_card', { p_showcase: showcaseId });
  if (error) throw new Error(errorText(error));
}

/** Gründer:in schaltet eine Karte des Teams aus oder ein */
export async function setTeamCardEnabled(cardId: string, enabled: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_team_card_enabled', { p_card: cardId, p_enabled: enabled });
  if (error) throw new Error(errorText(error));
}
