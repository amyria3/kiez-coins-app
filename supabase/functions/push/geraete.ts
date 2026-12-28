// Welche Geräte eine Mitteilung bekommen, wenn jemand KiezCoins und KiezCoins Kalender hat (2026-12-28, Umzug in den
// Kalender). Ohne Deno, damit tests/pushGeraete.test.ts es in Node prüfen kann.
//
// - Erinnerungen, Tagesplan, Termine und Kater-Schubser (Art `reminders`) gehören in den Kalender: Hat die Person die
//   Kalender-App auf einem Gerät angemeldet, gehen sie nur dorthin und nicht mehr an die KiezCoins-App. Sonst wie
//   bisher an KiezCoins. So kommt keine Erinnerung doppelt, wenn beide Apps auf einem Handy sind.
// - Alles andere (Nachrichten, Kommentare, Gruppen …) gehört zu KiezCoins; die Kalender-App bekommt es nie.
// - Web-Push hat je Browser nur eine Anmeldung, die beide Apps teilen (gleicher Ursprung app.kiezcoins.de, ein
//   Service Worker). Sie bekommt alles, genau einmal.
// - `app` fehlt (Migration 20261229000300 noch nicht eingespielt): Das Gerät zählt als KiezCoins, alles wie bisher.

export type PushApp = 'kiezcoins' | 'kalender';
export type PushDevice = { kind: 'web' | 'expo'; app?: PushApp | null };

export const CALENDAR_CATEGORIES = ['reminders'];

export function devicesFor<T extends PushDevice>(category: string, devices: T[]): T[] {
  const appOf = (d: T): PushApp => (d.app === 'kalender' ? 'kalender' : 'kiezcoins');
  const calendarThing = CALENDAR_CATEGORIES.includes(category);
  const hasCalendarApp = devices.some((d) => d.kind === 'expo' && appOf(d) === 'kalender');
  return devices.filter((d) => {
    if (d.kind === 'web') return true;
    if (appOf(d) === 'kalender') return calendarThing;
    return !(calendarThing && hasCalendarApp);
  });
}

/**
 * Link für die Kalender-App: Sie hat eigene Seiten. Eigene Erinnerung `/routine/<id>` → `/neu?id=<id>`, Termin aus
 * Gruppe `…karte=g:<id>` → `/neu?gruppe=<id>`, sonst der Tag (`/?tag=…`). `?konto=` und `ort=` bleiben erhalten, die
 * App braucht sie für die Knöpfe. KiezCoins und Web-Push behalten den alten Link.
 */
export function calendarUrl(url: string): string {
  const [path, query = ''] = url.split('?');
  const params = new URLSearchParams(query);
  const keep = new URLSearchParams();
  for (const k of ['konto', 'ort']) {
    const v = params.get(k);
    if (v) keep.set(k, v);
  }
  const own = /^\/routine\/([0-9a-f-]{36})\/?$/i.exec(path);
  const card = params.get('karte') ?? '';
  let target = '/';
  if (own) {
    target = '/neu';
    keep.set('id', own[1].toLowerCase());
  } else if (/^g:[0-9a-f-]{36}$/i.test(card)) {
    target = '/neu';
    keep.set('gruppe', card.slice(2).toLowerCase());
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(params.get('tag') ?? '')) keep.set('tag', params.get('tag') as string);
  const q = keep.toString();
  return q ? `${target}?${q}` : target;
}
