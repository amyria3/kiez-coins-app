import { supabase } from '../lib/supabase';
import { cleanCardKey } from './cardOnly.mjs';
import { errorText, photoUrl, signPhotos, uploadPhoto } from './remote';
import { ALL_ON, type Showcase, type TeamCardPerson } from './showcase';
import type { ImageSource } from './types';

/**
 * Eigene Digitale Visitenkarten (Daria, 2026-12-01, Migration 20261201000800). Seit 02.12.2026 gehört die Karte der
 * Person (Migration 20261202000300, Regel-Doc V1 bis V4): ohne Bezug oder zu einer Gruppe, in der sie Mitglied ist,
 * höchstens eine ohne Bezug und eine je Gruppe. Hat die Gruppe ein Schaufenster, gibt es der Karte den Rahmen.
 * Reine Regeln (Adressen, Angaben) stehen in data/teamCard.mjs.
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
  showcase_slug?: string | null;
  group_id?: string | null;
  showcase_id?: string | null;
  hidden?: string[] | null;
  hidden_links?: string[] | null;
  group_shown?: string[] | null;
};

const BASE_COLUMNS = 'id, slug, card_key, name, role, photo_path, email, phone, links, enabled, user_id, showcase_id';
// Ohne Migration 20261202000200 fehlt die Spalte: dann ohne sie lesen, statt die Karte als fehlend zu zeigen
const COLUMNS = `${BASE_COLUMNS}, from_showcase`;
// Bezug zur Gruppe (Migration 20261202000300)
const OWN_COLUMNS = `${COLUMNS}, group_id`;
// Ausgeblendete Angaben (Migration 20261202000800); fehlt sie, liest die App ohne
const OWN_HIDDEN = `${OWN_COLUMNS}, hidden, hidden_links`;
// Für die Gruppe freigegeben (Migration 20261207000800); fehlt sie, liest die App ohne
const OWN_GROUP = `${OWN_HIDDEN}, group_shown`;

/** Karten zu einem konspirativen Schaufenster tragen dessen Logo aus dem privaten Speicher (syncShowcasePhotos) */
async function toPeople(rows: Row[]): Promise<TeamCardPerson[]> {
  await signPhotos(rows.map((r) => r.photo_path));
  return rows.map(toPerson);
}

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
    groupId: r.group_id ?? undefined,
    showcaseId: r.showcase_id ?? undefined,
    hidden: (r.hidden ?? []).filter((h): h is 'email' | 'phone' => h === 'email' || h === 'phone'),
    hiddenLinks: r.hidden_links ?? [],
    groupShown: (r.group_shown ?? []).filter((h): h is 'email' | 'phone' => h === 'email' || h === 'phone'),
  };
}

/**
 * Karte ohne Schaufenster (Daria, 02.12.2026, V2): Karte, Knöpfe und vCard sind für ein Schaufenster gebaut. Diese
 * Hülle trägt nur die Person; leere Angaben des Schaufensters fallen auf der Karte ohnehin weg.
 */
export function personShell(person: TeamCardPerson): Showcase {
  return {
    id: '',
    groupId: person.groupId ?? '',
    name: person.name,
    slug: '',
    servicesCollapsed: false,
    links: [],
    termsReady: false,
    seoReady: false,
    bookingReady: false,
    paymentLinks: [],
    paymentReady: false,
    visibility: 'public',
    paid: false,
    switches: ALL_ON,
    inviteCode: '',
    cardOnly: [],
    cardOnlyLinks: [],
    cardReady: false,
    person,
    standalone: true,
  };
}

/** Die Karte des Schaufensters als Personenkarte zeigen */
export const withPerson = (s: Showcase, person: TeamCardPerson | null | undefined): Showcase => (person ? { ...s, person } : s);

/** Antwort zu einem Kartenschlüssel, siehe loadTeamCardByKey */
export type CardByKey = { person: TeamCardPerson; showcaseSlug: string | null } | { moved: string } | { gone: true } | { expired: true; publicSlug?: string; showcaseSlug?: string };

/**
 * Personenkarte über ihren Schlüssel, auch ohne Anmeldung (public_team_card). `showcaseSlug` null: Karte ohne
 * Schaufenster. `moved`: Die Karte gibt es nicht mehr, ihr Schaufenster schon (weiter zu dessen Karte). `gone`: Die
 * Karte gibt es nicht mehr (Regel-Doc V9a). null: falscher Schlüssel oder ältere Datenbank.
 */
export async function loadTeamCardByKey(key: string | undefined): Promise<CardByKey | null> {
  const k = cleanCardKey(key);
  if (!k) return null;
  const { data, error } = await supabase.rpc('public_team_card', { p_key: k });
  if (error || !data) return null;
  const r = data as { card?: Row; moved_to?: string; gone?: boolean; expired?: boolean; public_slug?: string; showcase_slug?: string };
  if (r.card) return { person: toPerson(r.card), showcaseSlug: r.card.showcase_slug ?? null };
  if (r.moved_to) return { moved: r.moved_to };
  if (r.gone) return { gone: true };
  if (r.expired) return { expired: true, publicSlug: r.public_slug ?? undefined, showcaseSlug: r.showcase_slug ?? undefined };
  return null;
}

/**
 * Öffentliche Fassung einer Karte über ihren Kurznamen (Daria, 02.12.2026, V11/V11a, Migration 20261202000800): wie
 * man sie bei Google oder in der Feed-Suche findet, ohne die ausgeblendeten Angaben. null: nicht auffindbar.
 */
export async function loadOpenCard(slug: string | undefined): Promise<{ person: TeamCardPerson; showcaseName?: string } | null> {
  if (!slug || !/^[a-z0-9-]{2,60}$/.test(slug)) return null;
  const { data, error } = await supabase.rpc('public_person_card_open', { p_slug: slug });
  if (error || !data) return null;
  const r = data as Row & { showcase_name?: string | null };
  return { person: { ...toPerson({ ...r, card_key: '' }), showcaseId: undefined }, showcaseName: r.showcase_name ?? undefined };
}

export type CardHit = { id: string; slug: string; name: string; role?: string; photo?: ImageSource; showcaseName?: string };

/** Karten in der Feed-Suche, wie Schaufenster (V11): Name und Rolle */
export async function searchCards(query: string): Promise<CardHit[]> {
  const { data, error } = await supabase.rpc('visitenkarte_suche', { p_query: query.trim(), p_limit: 50 });
  // Ohne Migration 20261202000800 gibt es die Suche nicht: dann einfach keine Karten statt eines Fehlers
  if (error) return [];
  return ((data ?? []) as { id: string; slug: string; name: string; role: string | null; photo_path: string | null; showcase_name: string | null }[]).map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    role: r.role ?? undefined,
    photo: photoUrl(r.photo_path),
    showcaseName: r.showcase_name ?? undefined,
  }));
}

/** Alle eigenen Karten. undefined: nicht ladbar (Migration 20261202000300 fehlt) */
export async function loadMyCards(userId: string): Promise<TeamCardPerson[] | undefined> {
  const read = (columns: string) => supabase.from('team_cards').select(columns).eq('user_id', userId).order('created_at');
  let { data, error } = await read(OWN_GROUP);
  if (error) ({ data, error } = await read(OWN_HIDDEN));
  if (error) ({ data, error } = await read(OWN_COLUMNS));
  if (error || !data) return undefined;
  return toPeople(data as unknown as Row[]);
}

/** Eine eigene Karte. null: keine (gelöscht oder fremd); undefined: nicht ladbar */
export async function loadMyCard(cardId: string, userId: string): Promise<TeamCardPerson | null | undefined> {
  const read = (columns: string) => supabase.from('team_cards').select(columns).eq('id', cardId).eq('user_id', userId).maybeSingle();
  let { data, error } = await read(OWN_GROUP);
  if (error) ({ data, error } = await read(OWN_HIDDEN));
  if (error) ({ data, error } = await read(OWN_COLUMNS));
  if (error) return undefined;
  return data ? (await toPeople([data as unknown as Row]))[0] : null;
}

/** Eigene Karte bei diesem Schaufenster. null: keine; undefined: nicht ladbar (z. B. Migration fehlt). */
export async function loadOwnTeamCard(showcaseId: string, userId: string): Promise<TeamCardPerson | null | undefined> {
  const read = (columns: string) => supabase.from('team_cards').select(columns).eq('showcase_id', showcaseId).eq('user_id', userId).maybeSingle();
  let { data, error } = await read(COLUMNS);
  if (error) ({ data, error } = await read(BASE_COLUMNS));
  if (error) return undefined;
  return data ? (await toPeople([data as unknown as Row]))[0] : null;
}

/** Alle Karten des Teams, nur für die Gründer:in (die Datenbank zeigt sonst nur die eigene) */
export async function loadTeamCards(showcaseId: string): Promise<TeamCardPerson[]> {
  const read = (columns: string) => supabase.from('team_cards').select(columns).eq('showcase_id', showcaseId).not('user_id', 'is', null).order('name');
  let { data, error } = await read(COLUMNS);
  if (error) ({ data, error } = await read(BASE_COLUMNS));
  if (error || !data) return [];
  return toPeople(data as unknown as Row[]);
}

export type TeamCardInput = {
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

/**
 * Karte anlegen (`cardId` null, mit Bezug `groupId` oder ohne) oder ändern. Wirft mit lesbarer Meldung der Datenbank,
 * z. B. „Zu dieser Gruppe hast Du schon eine Karte.“
 */
export async function savePersonCard(cardId: string | null, groupId: string | null, userId: string, input: TeamCardInput): Promise<TeamCardPerson> {
  let photoPath: string | null = input.photo === undefined ? null : (input.photoPath ?? null);
  if (isLocal(input.photo)) photoPath = await uploadPhoto(userId, input.photo!);
  const { data, error } = await supabase.rpc('save_person_card', {
    p_card: cardId,
    p_group: groupId,
    p_name: input.name,
    p_role: input.role,
    p_photo_path: photoPath,
    p_email: input.email,
    p_phone: input.phone,
    p_links: input.links,
  });
  if (error) throw new Error(missing(error) ? MISSING : errorText(error));
  return toPerson(data as Row);
}

/**
 * „Angaben aus ‹Schaufenster› übernehmen“ (Regel-Doc V5/V6): nur bei einer Karte zu einer Gruppe mit Schaufenster.
 * Aus: Mail und Telefon des Schaufensters bleiben als eigene Angaben stehen. Wirft mit lesbarer Meldung.
 */
export async function setCardFromShowcase(cardId: string, on: boolean): Promise<TeamCardPerson> {
  const { data, error } = await supabase.rpc('set_person_card_from_showcase', { p_card: cardId, p_on: on });
  if (error) throw new Error(missing(error) ? MISSING : errorText(error));
  return toPerson(data as Row);
}

/**
 * Angaben für die Öffentlichkeit ausblenden (Regel-Doc V11b, O4): Mail, Telefon und einzelne Links. Wer über einen
 * Teilen-Link kommt, sieht sie trotzdem. Wirft mit lesbarer Meldung, auch wenn Migration 20261202000800 fehlt.
 */
export async function setPersonCardHidden(cardId: string, hidden: ('email' | 'phone')[], hiddenLinks: string[]): Promise<TeamCardPerson> {
  const { data, error } = await supabase.rpc('set_person_card_hidden', { p_card: cardId, p_hidden: hidden, p_hidden_links: hiddenLinks });
  if (error) {
    if (error.code === 'PGRST202' || /set_person_card_hidden/.test(error.message)) {
      throw new Error('Ausblenden ist in der Datenbank noch nicht eingerichtet (Migration 20261202000800). Das liegt bei uns, nicht an Dir.');
    }
    throw new Error(errorText(error));
  }
  return toPerson(data as Row);
}

/** Karte löschen. Die Angaben verschwinden; ihr Link zeigt danach „Diese Karte gibt es nicht mehr“. */
export async function deleteCard(cardId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_person_card', { p_card: cardId });
  if (error) throw new Error(missing(error) ? MISSING : errorText(error));
}

// Ohne Migration kennt die Datenbank die Aufrufe nicht: den Grund nennen statt „noch einmal versuchen“ (Daria, 02.12.2026)
const MISSING = 'Visitenkarten ohne Schaufenster sind in der Datenbank noch nicht eingerichtet (Migration 20261202000300). Das liegt bei uns, nicht an Dir.';
const missing = (error: { code?: string; message: string }) => error.code === 'PGRST202' || /person_card/.test(error.message);

/** Gründer:in schaltet eine Karte des Teams aus oder ein */
export async function setTeamCardEnabled(cardId: string, enabled: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_team_card_enabled', { p_card: cardId, p_enabled: enabled });
  if (error) throw new Error(errorText(error));
}

/**
 * Schalter „Für Mitglieder der Gruppe ‹Name› ausblenden“ je ausgeblendeter Angabe einer Karte mit Bezug (Daria,
 * 07.12.2026). `shown`: Angaben, die alle Mitglieder der Gruppe in der App sehen. Wirft mit lesbarer Meldung, auch wenn
 * Migration 20261207000800 fehlt.
 */
export async function setPersonCardGroupShown(cardId: string, shown: ('email' | 'phone')[]): Promise<TeamCardPerson> {
  const { data, error } = await supabase.rpc('set_person_card_group_shown', { p_card: cardId, p_shown: shown });
  if (error) {
    if (error.code === 'PGRST202' || /set_person_card_group_shown/.test(error.message)) {
      throw new Error('Der Schalter für die Gruppe ist in der Datenbank noch nicht eingerichtet (Migration 20261207000800). Das liegt bei uns, nicht an Dir.');
    }
    throw new Error(errorText(error));
  }
  return toPerson(data as Row);
}
