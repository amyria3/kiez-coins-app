import { dayRows, DAY_TIMES, type DayPlan, type DayTimes } from '@kiezcoins/daten/data/dayRows';
import { localDate } from '@kiezcoins/daten/data/reminders';
import { busyOf, clockOf, minutesOf, suggestTimes } from '@kiezcoins/daten/data/suggestTimes';
import type { SuggestTime } from '@kiezcoins/routine/ReminderForm';

type Source = { shown: Omit<Parameters<typeof dayRows>[2], 'plan' | 'times'>; times: DayTimes; plan: DayPlan };

/**
 * Was der Tag gerade zeigt, für den Vorschlag bei „Feste Uhrzeit“ im Formular (Blatt I). Der Tag legt es hier ab,
 * das Formular rechnet damit, ohne neu zu laden. Direkt geöffnet (ohne Tag davor) gibt es keinen Vorschlag.
 */
let source: Source | null = null;
export const setFormSuggestSource = (next: Source | null) => {
  source = next;
};

/**
 * Freie Uhrzeit für einen Eintrag an `day`: wie die Vorschläge im Tag, aus Deinen Haken, „Passt am besten“ und der
 * ersten freien Lücke. Belegt ist alles mit Uhrzeit, auch andere Vorschläge; der Eintrag selbst zählt nicht mit.
 */
export const suggestForForm: SuggestTime = ({ day, id, minutes, daytimes }) => {
  if (!source) return null;
  const now = new Date();
  const today = localDate(now);
  if (day < today) return null;
  const { rows } = dayRows(day, now, { ...source.shown, times: source.times, plan: day === today ? source.plan : undefined });
  const others = rows
    .filter((r) => r.id !== id)
    .map((r) => ({
      ...r,
      endTime: r.suggestion ? clockOf(r.suggestion.start + r.suggestion.length) : r.endTime,
      travel: source?.plan.travel?.(r),
    }));
  const times = source.times ?? DAY_TIMES;
  const start = minutesOf(times.start);
  const from = day === today ? Math.max(start, now.getHours() * 60 + now.getMinutes()) : start;
  const [y, m, d] = day.split('-').map(Number);
  const s = suggestTimes(
    [{ key: 'neu', id: id ?? '', minutes, daytimes }],
    { day: new Date(y, m - 1, d, 12), from, end: minutesOf(times.end), busy: busyOf(others), history: source.plan.history },
    now,
  ).get('neu');
  return s ? { time: clockOf(s.start), habit: s.why.kind === 'habit' } : null;
};
