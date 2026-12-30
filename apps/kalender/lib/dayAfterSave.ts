/**
 * Tag, den der Kalender nach dem Speichern zeigt (Koordinator, 2026-12-30: Nach dem Speichern für einen anderen Tag
 * sprang die App ohne Hinweis zurück auf heute). Das Formular legt ihn ab, die Tagesansicht holt ihn beim Zurückkommen
 * einmal ab. Nur im Speicher der laufenden App, wie die Vorlage aus einer Nachricht.
 */
let pending: string | undefined;

/** `day`: JJJJ-MM-TT des gespeicherten Eintrags */
export function showDayAfterSave(day: string | undefined): void {
  pending = day;
}

/** Holt den Tag einmal ab */
export function takeDayAfterSave(): string | undefined {
  const d = pending;
  pending = undefined;
  return d;
}
