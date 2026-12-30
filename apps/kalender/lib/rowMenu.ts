import type { DayRow } from '@kiezcoins/daten/data/dayRows';
import type { Reminder } from '@kiezcoins/daten/data/reminders';
import { canPostpone, isOnce, isUndated, kindOf, pausedToday } from '@kiezcoins/daten/data/reminderDates';
import { appointmentMenu, calendarEventMenu, groupEntryMenu, taskMenu, type ActionId } from '@kiezcoins/ui/lib/actions';

/**
 * Menü an einer Zeile im Tag (2026-12-29, Prüfung Kalender: absagen und löschen ging im Kalender nicht). Dieselben
 * Listen wie an den Karten in KiezCoins (`@kiezcoins/ui/lib/actions`); was der Kalender noch nicht kann (Stapel
 * wählen, Später, Zur Gruppe), fällt beim Auflösen weg, weil die Seite dafür nichts übergibt. Reine Logik, getestet in
 * `tests/kalenderZeilenmenue.test.ts`.
 */
export function rowMenu(row: DayRow, of: { reminder?: Reminder; canEditGroup?: boolean }, now = new Date()): ActionId[] {
  const r = of.reminder;
  // Verbundene Kalender liest der Kalender nur: ausblenden wie in KiezCoins, Absagen gibt es dort nur für Cal.com-Buchungen
  if (row.source === 'event') return calendarEventMenu({ cancellable: false });
  // Gemeinsamer Kalender: bearbeiten und löschen nur, wer dort eintragen darf (`canEditCalendar`)
  if (row.source === 'group') return groupEntryMenu({ canEdit: !!of.canEditGroup, done: !!row.done });
  if (row.source !== 'reminder' || !r) return [];
  return reminderMenu(r, now);
}

/**
 * Menü einer eigenen Erinnerung, im Tag wie im Stapel: wie die Karten in KiezCoins. Im Stapel steht „Löschen“ immer
 * darin, auch an Offenem, denn dort löscht auch Wischen nach links (Maria, 2026-12-30); ist Wischen ausgeschaltet,
 * bleibt das Menü der Weg dazu.
 */
export function reminderMenu(r: Reminder, now = new Date(), { onStack = false }: { onStack?: boolean } = {}): ActionId[] {
  const ids = baseMenu(r, now);
  if (!onStack || ids.includes('delete')) return ids;
  const at = ids.indexOf('erase');
  return at < 0 ? [...ids, 'delete'] : [...ids.slice(0, at), 'delete', ...ids.slice(at)];
}

function baseMenu(r: Reminder, now: Date): ActionId[] {
  if (kindOf(r) === 'termin') return appointmentMenu({ stacked: !!r.stackId, doneToday: r.doneToday });
  const resting = r.doneToday || pausedToday(r) || !!r.postponedToday;
  return taskMenu({
    once: isOnce(r),
    stacked: !!r.stackId,
    doneToday: r.doneToday,
    skippedToday: !!r.skippedToday,
    postponedToday: !!r.postponedToday,
    resting,
    canPostpone: canPostpone(r, now),
    skipShown: false,
    undated: isUndated(r),
  });
}
