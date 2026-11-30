/**
 * Von selbst abhaken (Daria, 2026-11-30): Wer auf der Karte „Erledigt“ tippt und auf der Seite danach nichts wählt,
 * bekommt den Haken nach `AUTO_CHECK_MS` von selbst, wie mit „Nur abhaken“.
 *
 * Damit nichts ungewollt als erledigt zählt, läuft die Wartezeit nur, wenn die Seite gerade eben aus der Karte
 * geöffnet wurde: `armAutoCheck` beim Tippen, `isAutoCheckArmed` beim Öffnen der Seite. Die Marke verfällt mit dem
 * ersten Abhaken, mit „Anhalten“, beim Verlassen der Seite und nach einer Minute (`clearAutoCheck`). Neu laden, ein
 * Link oder Vor und Zurück im Browser finden deshalb keine Marke und warten auf einen Knopf.
 *
 * `isAutoCheckArmed` liest nur: React rendert eine Seite beim Öffnen oft mehrmals, bevor sie steht.
 */
export const AUTO_CHECK_MS = 8000;

/** Länger als das gilt die Marke nicht mehr (die Seite lädt sonst nie so lange) */
const ARM_TTL_MS = 60_000;

let armed: { id: string; at: number } | null = null;

export function armAutoCheck(id: string, now = Date.now()) {
  armed = { id, at: now };
}

export function isAutoCheckArmed(id: string | undefined, now = Date.now()): boolean {
  return !!armed && armed.id === id && now - armed.at <= ARM_TTL_MS;
}

export function clearAutoCheck() {
  armed = null;
}
