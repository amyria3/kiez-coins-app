/**
 * Was KiezCoins Digital Detox und KiezCoins Calendar über die gemeinsame App-Gruppe `group.de.kiezcoins.detox`
 * austauschen, als reine Logik an einer Stelle (getestet in tests/detoxKalender.test.ts). Alles bleibt auf dem Gerät.
 *
 * - `kalender_dein_tag` (Kalender schreibt, Detox liest): Tagesbeginn und Feierabend aus „Dein Tag“.
 * - `detox_fuer_kalender` (Detox schreibt, Kalender liest): Sperrzeiten mit Namen, Art, Anzahl der Apps, den Namen
 *   ihrer Zeitpläne bei Apple und den Enden, zu denen sie im Notfall freigegeben wurden.
 * - `detox_wecken` (Detox schreibt, Kalender liest): Kennung des Geräts und ein Schlüssel, mit dem der Kalender
 *   Detox nach geänderten Zeiten im Hintergrund weckt (Edge Function `detox`, Aktion `wecken`). Der Schlüssel taugt
 *   nur dafür, nicht für den Notfall.
 * - `events_<Zeitplan>_intervalDidStart` / `…_intervalDidEnd` (Apples Erweiterung von Detox schreibt, über
 *   react-native-device-activity): Zeitpunkt in Millisekunden, zu dem eine Sperre zuletzt begann und endete.
 *
 * Entschieden (Maria Arkadieff, 2026-12-29): Eine gehaltene Sperrzeit zählt im Kalender als geschafft.
 */

export const KEY_DAY = 'kalender_dein_tag';
export const KEY_VIEW = 'detox_fuer_kalender';
export const KEY_WAKE = 'detox_wecken';

/** Arten, die der Kalender als Block im Tag zeigen kann. „Immer“ und „nach Nutzungsdauer“ haben keine feste Zeit. */
export type HeldMode = 'untilEvening' | 'fromEvening' | 'times';

export type ViewPlan = {
  id: string;
  name: string;
  mode: 'untilEvening' | 'fromEvening' | 'times' | 'always' | 'limit';
  on: boolean;
  /** Apps, Kategorien und Webseiten zusammen, wie Detox sie in der Liste zählt */
  apps: number;
  /** Namen der Zeitpläne bei Apple (lib/plans.ts `schedules`) */
  schedules: string[];
  /** Enden der Sperren, die im Notfall freigegeben wurden (ISO), die letzten 40 Tage */
  released: string[];
};

export type DetoxView = { version: 1; plans: ViewPlan[] };
export type WakeKey = { device: string; key: string };

const KEEP_RELEASED_MS = 40 * 86_400_000;

type PlanLike = { id: string; name: string; mode: ViewPlan['mode']; on: boolean; appCount: number; releasedUntil?: string };

/**
 * Sicht für den Kalender aus den Sperrzeiten von Detox. Freigaben aus der vorigen Sicht bleiben 40 Tage stehen, denn
 * `releasedUntil` hält nur die letzte. `scheduleNames` liefert die Zeitpläne einer Sperrzeit.
 */
export function viewFor(plans: PlanLike[], scheduleNames: (plan: PlanLike) => string[], apps: (plan: PlanLike) => number, previous: DetoxView | null, now: Date): DetoxView {
  const since = now.getTime() - KEEP_RELEASED_MS;
  return {
    version: 1,
    plans: plans.map((p) => {
      const before = previous?.plans.find((q) => q.id === p.id)?.released ?? [];
      const all = new Set([...before, ...(p.releasedUntil ? [p.releasedUntil] : [])]);
      return {
        id: p.id,
        name: p.name,
        mode: p.mode,
        on: p.on,
        apps: apps(p) || p.appCount,
        schedules: scheduleNames(p),
        released: [...all].filter((iso) => new Date(iso).getTime() >= since).sort(),
      };
    }),
  };
}

export type Held = { plan: string; name: string; from: Date; to: Date };

/** Schlüssel, unter dem Apples Erweiterung den letzten Aufruf eines Zeitplans ablegt (react-native-device-activity) */
export const eventKey = (schedule: string, callback: 'intervalDidStart' | 'intervalDidEnd') => `events_${schedule}_${callback}`;

const HELD_MODES: ViewPlan['mode'][] = ['untilEvening', 'fromEvening', 'times'];

/**
 * Gehaltene Sperrzeiten: Die letzte Sperre je Zeitplan begann und endete, und keine Freigabe im Notfall endete in ihr.
 * Apple legt je Zeitplan nur den letzten Beginn und das letzte Ende ab; der Kalender merkt sich darum, was er gesehen
 * hat (später, mit der Anzeige). Eine Sperre, die gerade läuft (Beginn nach dem letzten Ende), zählt noch nicht.
 */
export function heldBlocks(view: DetoxView | null, read: (key: string) => number | null): Held[] {
  if (!view || view.version !== 1) return [];
  const out: Held[] = [];
  for (const plan of view.plans) {
    if (!HELD_MODES.includes(plan.mode)) continue;
    for (const s of plan.schedules) {
      const start = read(eventKey(s, 'intervalDidStart'));
      const end = read(eventKey(s, 'intervalDidEnd'));
      if (!start || !end || end <= start) continue;
      // Freigegeben bis zum Ende dieser Sperre: Das Ende liegt eine Minute um das Ende herum (Apple ruft etwas später)
      const released = plan.released.some((iso) => {
        const t = new Date(iso).getTime();
        return t > start && t <= end + 60_000;
      });
      if (!released) out.push({ plan: plan.id, name: plan.name, from: new Date(start), to: new Date(end) });
    }
  }
  return out.sort((a, b) => a.from.getTime() - b.from.getTime());
}

/** Anzahl der Apps für die Zeilen „Bis Feierabend“ und „Ab Feierabend“ in „Dein Tag“; 0, wenn keine Sperrzeit an ist */
export function appsFor(view: DetoxView | null, mode: 'untilEvening' | 'fromEvening'): number {
  if (!view || view.version !== 1) return 0;
  return view.plans.filter((p) => p.mode === mode && p.on).reduce((sum, p) => sum + p.apps, 0);
}

/** Geänderte Tageszeiten? Nur dann weckt der Kalender Detox. */
export const dayTimesChanged = (before: { start: string; end: string } | null, after: { start: string; end: string }) =>
  !before || before.start !== after.start || before.end !== after.end;
