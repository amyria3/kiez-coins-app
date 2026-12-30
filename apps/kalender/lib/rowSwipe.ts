import type { DayRow } from '@kiezcoins/daten/data/dayRows';

/** Was Wischen an einer Zeile tut: rechts erledigt, links „Nicht erledigt“ oder „Bearbeiten“ */
export type SwipeKind = 'done' | 'undone' | 'edit';

/** Abhakbar: Aufgaben und Habits, eigene und aus Gruppen; Termine, Verbundenes und Gemerktes nicht */
export const tickable = (row: DayRow) =>
  (row.source === 'reminder' || row.source === 'group') && row.sign !== 'termin' && !row.cancelled && row.group?.myAnswer !== 'no';

/**
 * Wischen im Tag am Handy (Maria Arkadieff, 2026-12-29: „Nach links Undo, nach rechts Done“). Nur an eigenen Einträgen
 * (2026-12-29: „wischbewegungen nur für sachen die ausschließlich meine steuerung der app betreffen - das meint meinen
 * umgang mit meinen items in meiner datenbank in der app“): Aufgaben, Habits und Vorschläge rechts erledigt, erledigt
 * links „Nicht erledigt“; eigene Termine links „Bearbeiten“ (Maria, 2026-12-30: „Wieso können wir bei eigenen
 * Terminen … nicht so was wie bearbeiten machen?“). Gemeinsame Kalender (ihr Haken gilt für die ganze Gruppe),
 * verbundene und gemerkte Einträge, Einladungen und Abgesagtes wischen nicht. Abhaken nur, wo das Kästchen abhakt
 * (`canTick`: heute). Reine Logik, getestet in `tests/kalenderWischen.test.ts`.
 */
export function swipeKinds(row: DayRow, canTick: boolean): { right?: SwipeKind; left?: SwipeKind } {
  if (row.source !== 'reminder' || row.cancelled) return {};
  if (row.sign === 'termin') return { left: 'edit' };
  if (!canTick || !tickable(row)) return {};
  return row.done ? { left: 'undone' } : { right: 'done' };
}
