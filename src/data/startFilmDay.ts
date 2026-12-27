/**
 * Startfilm des Katers höchstens einmal am Tag (Maria Arkadieff, 2026-12-27: „nur 1 mal am Tag anzeigen“).
 * Ein Tag ist der Kalendertag auf dem Gerät: Nach Mitternacht läuft der Film beim nächsten Start wieder.
 * Reine Logik ohne React Native, getestet in tests/startFilm.test.ts.
 */

/** Kalendertag auf dem Gerät als „2026-12-27“ */
export function localDay(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Läuft der Film heute noch? `lastDay` ist der Tag, an dem er zuletzt lief (oder nichts). */
export function startFilmDue(lastDay: string | null | undefined, now: Date): boolean {
  return lastDay !== localDay(now);
}
