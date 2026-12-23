/**
 * Knöpfe in Mitteilungen (Maria, 2026-12-22: „Wenn ich gefragt werde ‚willst Du jetzt spazieren gehen?‘, wäre es schön,
 * wenn ich sagen kann ‚bin gerade dabei, abhaken‘“). Aus dem Link einer Mitteilung folgt, worauf sie sich bezieht und
 * welche Knöpfe sie trägt. Dieselbe Zuordnung steht in der Edge Function `push` (`expoCategory`), die Deno nicht aus
 * der App laden kann; beide halten `tests/pushTarget.test.ts` gleich.
 *
 * - Eigene Erinnerung (`/routine/<id>`): „Erledigt“ und „In einer Stunde“
 * - Nachricht (`/chat/<id>`): „Antworten“ mit Eingabefeld
 * Tagesplan, gemerkte Schaufenster-Termine und Kalender-Termine verlinken nur `/routine` und haben keine Knöpfe: Dort
 * gibt es nichts abzuhaken.
 */

export const REMINDER_CATEGORY = 'erinnerung';
export const MESSAGE_CATEGORY = 'nachricht';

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

/** Kategorie der Knöpfe zu Art und Link, wie sie die Edge Function an Expo schickt */
export function pushCategory(category: string, url: string): string | null {
  const target = pushTarget(url);
  if (category === 'reminders' && target?.kind === 'reminder') return REMINDER_CATEGORY;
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
