// Geräte je App (Maria Arkadieff, 2026-12-28, Kalender als eigene App, Migration 20261228000100_push_je_app).
// Reine Logik ohne Deno, damit tests/pushGeraete.test.ts sie prüfen kann.

export type PushApp = 'kiezcoins' | 'kalender';
export type PushDevice = { id: string; kind: 'web' | 'expo'; endpoint: string; app?: PushApp | null };

/**
 * Erinnerungen, Tagesplan und Kater-Schubser (Kategorie `reminders`) gehen an die Kalender-App, wenn die Person sie auf
 * einem Gerät angemeldet hat, sonst wie bisher an KiezCoins. Alles andere geht nur an KiezCoins. Ohne Spalte `app`
 * (Migration noch nicht eingespielt) zählt jedes Gerät als KiezCoins, es bleibt also alles wie vorher.
 */
export function devicesFor<D extends PushDevice>(category: string, list: D[]): D[] {
  const app = (d: D): PushApp => d.app ?? 'kiezcoins';
  const calendar = list.filter((d) => app(d) === 'kalender');
  if (category === 'reminders' && calendar.length) return calendar;
  return list.filter((d) => app(d) === 'kiezcoins');
}
