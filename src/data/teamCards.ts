import { supabase } from '../lib/supabase';
import { openCardLink, withDevice } from './cardLink';
import { cleanCardKey, showsMoreThan } from './cardOnly.mjs';
import { errorText, photoUrl, signPhotos, uploadPhoto } from './remote';
import { ALL_ON, loadPublicShowcase, type Showcase, type TeamCardPerson } from './showcase';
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
};

const BASE_COLUMNS = 'id, slug, card_key, name, role, photo_path, email, phone, links, enabled, user_id, showcase_id';
// Ohne Migration 20261202000200 fehlt die Spalte: dann ohne sie lesen, statt die Karte als fehlend zu zeigen
const COLUMNS = `${BASE_COLUMNS}, from_showcase`;
// Bezug zur Gruppe (Migration 20261202000300)
const OWN_COLUMNS = `${COLUMNS}, group_id`;
// Ausgeblendete Angaben (Migration 20261202000800); fehlt sie, liest die App ohne
const OWN_HIDDEN = `${OWN_COLUMNS}, hidden, hidden_links`;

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
  };
}

/**
 * Karte ohne Schaufenster: Karte, Knöpfe und vCard sind für ein Schaufenster gebaut. Diese Hülle trägt nur die Person;
 * leere Angaben des Schaufensters fallen auf der Karte ohnehin weg. Erreichbar ist sie nur über ihren Link
 * (Entscheidungszweig Z1, Maria, 09.12.2026) und für Mitglieder der Gruppe im Profil der Person (loadMemberCards).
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
/** `temporary`: Das erste Gerät sieht in den 2 Std. mehr als später (FIRST_DEVICE_CARD_LINK in privacy.ts) */
export type CardByKey = { person: TeamCardPerson; showcaseSlug: string | null; temporary?: boolean } | { moved: string } | { gone: true } | { expired: true };

/**
 * Personenkarte über ihren Schlüssel, auch ohne Anmeldung (public_team_card). `showcaseSlug` null: Karte ohne
 * Schaufenster. `moved`: Die Karte gibt es nicht mehr, ihr Schaufenster schon (weiter zu dessen Karte). `gone`: Die
 * Karte gibt es nicht mehr (Regel-Doc V9a). `expired`: Der Link gilt nicht mehr; die Datenbank verrät dann nichts über
 * die Karte (nur per Link, Maria, 09.12.2026). null: falscher Schlüssel oder ältere Datenbank.
 */
export async function loadTeamCardByKey(key: string | undefined): Promise<CardByKey | null> {
  const k = cleanCardKey(key);
  if (!k) return null;
  // Erst öffnen: Das erste Gerät bekommt den Link (Migration 20261209000900), dann mit seiner Kennung lesen
  const { device, state } = await openCardLink(k);
  const { data, error } = await supabase.rpc('public_team_card', withDevice({ p_key: k }, device));
  if (error || !data) return null;
  const r = data as { card?: Row; moved_to?: string; gone?: boolean; expired?: boolean };
  if (r.card) return { person: toPerson(r.card), showcaseSlug: r.card.showcase_slug ?? null, temporary: state === 'alles' && (await moreThanLater(k, r.card)) };
  if (r.moved_to) return { moved: r.moved_to };
  if (r.gone) return { gone: true };
  if (r.expired) return { expired: true };
  return null;
}

/**
 * Sieht dieses Gerät mehr, als derselbe Link ohne Gerätekennung zeigt? Ohne Kennung zeigt die Datenbank, was später
 * und auf anderen Geräten zu sehen ist, bei einer Rolle (Person selbst, Gründer:in, Mitglied der Gruppe) alles.
 * Ohne Antwort: kein Hinweis.
 */
async function moreThanLater(key: string, card: Row): Promise<boolean> {
  const { data, error } = await supabase.rpc('public_team_card', { p_key: key });
  const later = (data as { card?: Row } | null)?.card;
  return !error && !!later && showsMoreThan(card, later);
}

/**
 * Kontaktdatei, die andere weitergeben (Maria Arkadieff, 09.12.2026: „das sollte die Karte OHNE die ausgeblendeten
 * Daten weitergeben, also wie der abgelaufene Link halt“). Die Datenbank liefert die Angaben der Personenkarte ohne
 * Ausgeblendetes, für alle gleich (public_team_card_weitergabe, Migration 20261209000900). Ohne Antwort (Fehler,
 * ältere Datenbank): nur Name und Rolle, damit nie mehr weitergeht als gewollt.
 */
export async function loadPersonToPass(person: TeamCardPerson): Promise<TeamCardPerson> {
  const k = cleanCardKey(person.cardKey);
  const { data, error } = k ? await supabase.rpc('public_team_card_weitergabe', { p_key: k }) : { data: null, error: null };
  const r = data as Pick<Row, 'email' | 'phone' | 'links'> | null;
  return {
    ...person,
    email: !error && r ? r.email ?? undefined : undefined,
    phone: !error && r ? r.phone ?? undefined : undefined,
    links: !error && r ? r.links ?? [] : [],
    hidden: [],
    hiddenLinks: [],
  };
}

/**
 * Die ganze Karte so, wie andere sie weitergeben: Personenkarte über loadPersonToPass, Rahmen des Schaufensters ohne
 * die Angaben nur für die Karte (loadPublicShowcase mit `cardFields: false`). Ohne Rahmen: ohne Adresse, Mail,
 * Telefon und Links. Der Link darin bleibt der, mit dem die Person die Karte geöffnet hat.
 */
export async function loadCardToPass(s: Showcase): Promise<Showcase> {
  const person = s.person ? await loadPersonToPass(s.person) : undefined;
  if (s.standalone) return { ...s, person };
  const frame = await loadPublicShowcase(s.slug, s.linkKey ?? s.cardKey ?? s.person?.cardKey, { cardFields: false }).catch(() => null);
  const safe = frame ?? { ...s, address: undefined, coords: undefined, email: undefined, phone: undefined, links: [] };
  return { ...safe, cardKey: undefined, person };
}

/** Karte einer anderen Person zu einer gemeinsamen Gruppe, siehe loadMemberCards */
export type MemberCard = { person: TeamCardPerson; groupName: string; showcaseName?: string };

/**
 * Karten einer anderen Person für Mitglieder derselben Gruppe, nur angemeldet (Maria, 09.12.2026: Knopf im Profil der
 * Person, Route `user/[id]/visitenkarte`; group_member_cards, Migration 20261209000500). Mitglieder der Gruppe sehen die
 * Karte ganz, auch Ausgeblendetes, ohne Schalter (Maria, 09.12.2026, 19:32). Zu einer konspirativen Gruppe oder einem
 * konspirativen Schaufenster und ausgeschaltete Karten: keine. Ohne gemeinsame Gruppe: keine.
 */
export async function loadMemberCards(userId: string): Promise<MemberCard[]> {
  const { data, error } = await supabase.rpc('group_member_cards', { p_user: userId });
  if (error || !Array.isArray(data)) return [];
  return (data as (Row & { group_name: string; showcase_name?: string | null })[]).map((r) => ({
    // Ohne Schlüssel: Die Karte lässt sich von hier aus nicht weitergeben (nur per Link)
    person: { ...toPerson({ ...r, card_key: '' }), showcaseId: undefined },
    groupName: r.group_name,
    showcaseName: r.showcase_name ?? undefined,
  }));
}

/** Alle eigenen Karten. undefined: nicht ladbar (Migration 20261202000300 fehlt) */
export async function loadMyCards(userId: string): Promise<TeamCardPerson[] | undefined> {
  const read = (columns: string) => supabase.from('team_cards').select(columns).eq('user_id', userId).order('created_at');
  let { data, error } = await read(OWN_HIDDEN);
  if (error) ({ data, error } = await read(OWN_COLUMNS));
  if (error || !data) return undefined;
  return toPeople(data as unknown as Row[]);
}

/** Eine eigene Karte. null: keine (gelöscht oder fremd); undefined: nicht ladbar */
export async function loadMyCard(cardId: string, userId: string): Promise<TeamCardPerson | null | undefined> {
  const read = (columns: string) => supabase.from('team_cards').select(columns).eq('id', cardId).eq('user_id', userId).maybeSingle();
  let { data, error } = await read(OWN_HIDDEN);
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
