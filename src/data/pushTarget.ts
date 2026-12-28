/**
 * Knöpfe in Mitteilungen (Maria, 2026-12-22: „Wenn ich gefragt werde ‚willst Du jetzt spazieren gehen?‘, wäre es schön,
 * wenn ich sagen kann ‚bin gerade dabei, abhaken‘“). Aus dem Link einer Mitteilung folgt, worauf sie sich bezieht und
 * welche Knöpfe sie trägt. Dieselbe Zuordnung steht in der Edge Function `push` (`expoCategory`), die Deno nicht aus
 * der App laden kann; beide halten `tests/pushTarget.test.ts` gleich.
 *
 * - Eigene Erinnerung (`/routine/<id>`): „Erledigt“ und „In einer Stunde“
 * - Nachricht (`/chat/<id>`): „Antworten“ mit Eingabefeld
 * - Mit Ort (`?ort=…`, Maria, 2026-12-28: „in Google Maps öffnen, eine Option. In KiezCoins öffnen oder Termin anzeigen,
 *   die andere Option“): eigene
 *   Erinnerung zusätzlich „In Google Maps öffnen“; Termin aus einem Kalender oder Schaufenster (`/routine?tag=…`)
 *   „Termin anzeigen“ und „In Google Maps öffnen“.
 * Tagesplan und Termine ohne Ort haben keine Knöpfe. Tippen öffnet bei Terminen den Tag und die Karte.
 */

export const REMINDER_CATEGORY = 'erinnerung';
export const MESSAGE_CATEGORY = 'nachricht';
export const REMINDER_PLACE_CATEGORY = 'erinnerung-ort';
export const EVENT_PLACE_CATEGORY = 'termin-ort';

export type PushTarget = { kind: 'reminder'; id: string } | { kind: 'chat'; otherId: string };

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const REMINDER = new RegExp(`^/routine/(${UUID})(?:[?#]|$)`, 'i');
const CHAT = new RegExp(`^/chat/(${UUID})(?:[?#]|$)`, 'i');

/** Worauf sich der Link einer Mitteilung bezieht; `null` ohne Knöpfe */
export function pushTarget(url: string | undefined | null): PushTarget | null {
  if (!url) return null;
  const r = REMINDER.exec(url);
  if (r) return { kind: 'reminder', id: r[1].toLowerCase() };
  const c = CHAT.exec(url);
  if (c) return { kind: 'chat', otherId: c[1].toLowerCase() };
  return null;
}

/** Konto, für das die Mitteilung gilt, wenn sich mehrere Konten ein Gerät teilen (`?konto=`, Edge Function `push`) */
export function pushAccount(url: string | undefined | null): string | null {
  const m = /[?&]konto=([0-9a-f-]{36})/i.exec(url ?? '');
  return m ? m[1].toLowerCase() : null;
}

/** Ort einer Erinnerung oder eines Termins (`ort=`), für „In Google Maps öffnen“ */
export function pushPlace(url: string | undefined | null): string | null {
  const m = /[?&]ort=([^&#]+)/.exec(url ?? '');
  if (!m) return null;
  try {
    return decodeURIComponent(m[1].replace(/\+/g, ' ')).trim() || null;
  } catch {
    return null;
  }
}

/** Google Maps im Web: öffnet auf dem iPhone und unter Android die App Google Maps, wenn sie da ist, sonst die Website */
export const googleMapsUrl = (place: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.trim())}`;

/** Termin aus Kalender oder Schaufenster: Link auf den Tag in Routine (`/routine?tag=…`) */
const isDayLink = (url: string) => /^\/routine(?:[?#]|$)/i.test(url);

/** Kategorie der Knöpfe zu Art und Link, wie sie die Edge Function an Expo schickt */
export function pushCategory(category: string, url: string): string | null {
  const target = pushTarget(url);
  const place = !!pushPlace(url);
  if (category === 'reminders' && target?.kind === 'reminder') return place ? REMINDER_PLACE_CATEGORY : REMINDER_CATEGORY;
  if (category === 'reminders' && place && isDayLink(url)) return EVENT_PLACE_CATEGORY;
  if (category === 'messages' && target?.kind === 'chat') return MESSAGE_CATEGORY;
  return null;
}

/** Chat-Liste oder ein Chat (`/chat`, `/chat/<id>`), auch mit `?…` dahinter */
export const isChatPath = (path: string | undefined | null): boolean => /^\/chat(?:[/?#]|$)/i.test(path ?? '');

/**
 * Still, solange ein Chat offen ist (Maria, 2026-12-23: „Keine Mitteilungen bei offenem Chat, egal ob mit dieser Person
 * oder nicht“): Nachrichten erscheinen dann ohnehin in der Liste bzw. im Verlauf. Termine und alle anderen Arten kommen
 * weiter, denn die sieht man im Chat nicht. Gilt nur für die offene App; im Hintergrund zeigt das System alles.
 */
export function quietInOpenApp(url: string | undefined | null, openPath: string | undefined | null): boolean {
  return pushTarget(url)?.kind === 'chat' && isChatPath(openPath);
}
