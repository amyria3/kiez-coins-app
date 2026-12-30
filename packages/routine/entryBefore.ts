import { useEffect, useState } from 'react';

import { upcomingCalendarEvents } from '@kiezcoins/daten/data/calendar';
import { loadGroupEntries } from '@kiezcoins/daten/data/groupCalendar';
import { loadReminders } from '@kiezcoins/daten/data/reminders';
import { entryBefore, type EntryBefore } from '@kiezcoins/daten/data/travelStart';
import { useAccount } from '@kiezcoins/daten/lib/account';

/** So weit voraus kennt die App Termine aus verbundenen Kalendern (wie die Zeile unter dem Datumsfeld) */
const CALENDAR_DAYS = 60;

/**
 * Termin davor mit Ort für einen Termin, der um `startsAt` beginnt (Deine Orte, Maria Arkadieff, 2026-12-30): eigene
 * Termine, verbundene und gemeinsame Kalender (`entryBefore`). Lädt einmal beim Öffnen; ohne Beginn `null`.
 * `skip`: der Termin selbst.
 */
export function useEntryBefore(startsAt: Date | undefined, skip: { id?: string; place?: string }): EntryBefore | null {
  const { userId } = useAccount();
  const [sources, setSources] = useState<Parameters<typeof entryBefore>[1] | null>(null);
  const wanted = !!startsAt;
  useEffect(() => {
    if (!wanted || sources) return;
    let alive = true;
    Promise.all([
      loadReminders().catch(() => null),
      upcomingCalendarEvents(CALENDAR_DAYS).catch(() => []),
      loadGroupEntries().catch(() => null),
    ]).then(([list, events, group]) => {
      if (alive) setSources({ list: list ?? [], events, group: group ?? [], me: userId });
    });
    return () => {
      alive = false;
    };
  }, [wanted, sources, userId]);
  const at = startsAt?.getTime();
  const [before, setBefore] = useState<EntryBefore | null>(null);
  useEffect(() => {
    const next = at !== undefined && sources ? entryBefore(new Date(at), sources, skip) : null;
    // Nur bei einer echten Änderung neu setzen, damit die Ortssuche nicht neu startet
    setBefore((old) =>
      old?.title === next?.title && old?.place === next?.place && old?.endsAt.getTime() === next?.endsAt.getTime() ? old : next,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, sources, skip.id, skip.place]);
  return before;
}

/** „JJJJ-MM-TT“ und „HH:MM“ als Zeitpunkt in Ortszeit */
export function atLocal(day: string, hhmm: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  const [h, min] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d, h, min);
}
