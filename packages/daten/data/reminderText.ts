// Zeitangaben einer Erinnerung in Worten („Heute bis 18:00“, „Mo, Mi · 18:00“), für KiezCoins und den Kalender.
import { getLanguage, localeTag, t } from '@kiezcoins/sprache/texts';
import { weekdayShort } from './weekdays';
import { addDays, END_OF_DAY, isoWeekday, isUndated, localDate, type Reminder } from './reminders';
import { challengeDay } from './reminderDates';

/** Einmalig: „Heute bis 18:00“, „Morgen um 9:00“, „Do, 12.11. von 9:00 bis 11:00“, „bis Sa, 22.11.“ */
export function whenText(r: Pick<Reminder, 'onDate' | 'atTime' | 'untilTime'>, now = new Date()): string {
  const day = dayName(r.onDate ?? '', now);
  // Frist bis zu einem Tag (Daria, 2026-11-16)
  if (!r.atTime && r.untilTime === END_OF_DAY) {
    if (r.onDate === localDate(now)) return t('bis heute');
    if (r.onDate === localDate(addDays(1, now))) return t('bis morgen');
    return t('bis {day}', { day });
  }
  if (r.atTime && r.untilTime) return t('{day} von {from} bis {until}', { day, from: r.atTime, until: r.untilTime });
  if (r.untilTime) return t('{day} bis {until}', { day, until: r.untilTime });
  if (r.atTime) return t('{day} um {at}', { day, at: r.atTime });
  return day;
}

/** „Heute“, „Morgen“ oder „Do, 12.11.“ für ein Datum „JJJJ-MM-TT“ */
export function dayName(date: string, now = new Date()): string {
  if (date === localDate(now)) return t('Heute');
  if (date === localDate(addDays(1, now))) return t('Morgen');
  const [y, m, d] = date.split('-').map(Number);
  const wd = isoWeekday(new Date(y, m - 1, d));
  return `${weekdayShort(wd)}, ${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.`;
}

/** „4× pro Woche“, „Mo, Mi, Fr · 18:00“, „Mo, Mi bis 10:00“ oder „Morgen um 9:00“ */
/** Me-Challenge mit Dauer: „Me-Challenge, Tag 12 von 30“ (Blatt H), danach „Me-Challenge, 30 Tage vorbei“ */
export function challengeText(r: Reminder, now = new Date()): string | null {
  const c = challengeDay(r, now);
  if (!c) return null;
  return c.over ? t('Me-Challenge, {n} Tage vorbei', { n: c.of }) : t('Me-Challenge, Tag {day} von {of}', { day: c.day, of: c.of });
}

export function goalText(r: Reminder): string {
  if (isUndated(r)) return t('Irgendwann');
  if (r.onDate) return `${whenText(r)} · ${r.required === false ? t('Optional') : t('Pflicht')}`;
  if (r.perWeek)
    return r.preferredDay
      ? t('{n}× pro Woche · am liebsten {day}', { n: r.perWeek, day: weekdayShort(r.preferredDay) })
      : t('{n}× pro Woche', { n: r.perWeek });
  // Alle sieben Tage heißen „Jeden Tag“ statt einer Liste (2026-11-30)
  const days = r.weekdays?.length === 7 ? t('Jeden Tag') : (r.weekdays ?? []).map(weekdayShort).join(', ');
  if (r.atTime && r.untilTime) return t('{day} von {from} bis {until}', { day: days, from: r.atTime, until: r.untilTime });
  if (r.untilTime) return t('{day} bis {until}', { day: days, until: r.untilTime });
  return r.atTime ? `${days} · ${r.atTime}` : days;
}

const WEEKDAYS_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

/** Langer Tagesname, 1 = Montag … 7 = Sonntag; andere Sprachen vom System (Intl) */
export function weekdayLong(day: number): string {
  if (getLanguage() === 'de') return WEEKDAYS_LONG[day - 1];
  try {
    return new Intl.DateTimeFormat(localeTag(), { weekday: 'long' }).format(new Date(2024, 0, day));
  } catch {
    return WEEKDAYS_LONG[day - 1];
  }
}
