import type { Point } from './travel';

/**
 * Deine Orte (Maria Arkadieff, 2026-12-30: „Orte mit Tagen und Uhrzeit“): ein eigener Ort mit Namen, gerundetem Punkt
 * und auf Wunsch Wochentagen (1 = Montag) und Uhrzeiten. Bis vor von heißt über Mitternacht. Tabelle `travel_places`.
 */
export type TravelPlace = {
  id: string;
  name: string;
  point: Point;
  weekdays?: number[];
  from?: string;
  until?: string;
  /** Jede zweite Woche (Maria Arkadieff, 2026-12-30): Montag einer Woche, in der der Ort gilt, „JJJJ-MM-TT“ */
  everyOtherFrom?: string;
};

/** Termin davor mit Ort, wie der Kalender ihn kennt */
export type TravelBefore = { title: string; point: Point; endsAt: Date };

/** Wovon der Kalender den Weg rechnet: Termin davor, Ort für diese Zeit oder Zuhause */
export type TravelStart = { kind: 'before' | 'place' | 'home'; name: string; point: Point };

/** So lange darf der Termin davor höchstens vorher enden, damit der Weg von dort zählt */
export const BEFORE_HOURS = 2;

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
/** Montag 1 bis Sonntag 7 */
const weekdayOf = (d: Date) => ((d.getDay() + 6) % 7) + 1;

/** Montag der Woche von `d`, Mitternacht Ortszeit */
export function mondayOf(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - (weekdayOf(d) - 1));
}

/** Gilt der Ort in der Woche dieses Tages? Bei jeder zweiten Woche nur in geraden Abständen zur Startwoche. */
export function inWeek(place: Pick<TravelPlace, 'everyOtherFrom'>, day: Date): boolean {
  if (!place.everyOtherFrom) return true;
  const [y, m, d] = place.everyOtherFrom.split('-').map(Number);
  // Gerundet, weil eine Woche mit Zeitumstellung eine Stunde länger oder kürzer ist
  const weeks = Math.round((mondayOf(day).getTime() - new Date(y, m - 1, d).getTime()) / (7 * 24 * 3600 * 1000));
  return weeks % 2 === 0;
}

/** Ist die Person zu diesem Zeitpunkt an diesem Ort? Ohne Tage gilt der Ort nie von selbst. */
export function isAt(place: TravelPlace, at: Date): boolean {
  if (!place.weekdays?.length) return false;
  const day = (d: Date) => place.weekdays!.includes(weekdayOf(d)) && inWeek(place, d);
  const now = at.getHours() * 60 + at.getMinutes();
  if (!place.from || !place.until) return day(at);
  const from = minutesOf(place.from);
  const until = minutesOf(place.until);
  if (from < until) return day(at) && now >= from && now < until;
  // Über Mitternacht: der Abend gehört zum Tag, an dem es anfängt, der Morgen zum Tag davor
  if (now >= from) return day(at);
  if (now < until) return day(new Date(at.getTime() - 24 * 3600 * 1000));
  return false;
}

/**
 * Startpunkt für einen Termin, der um `at` beginnt: der Ort des Termins davor, wenn er höchstens 2 Stunden vorher
 * endet; sonst der Ort, an dem die Person zu dieser Zeit ist (bei mehreren der zuerst eingetragene); sonst Zuhause.
 * Ohne alles `null`. Gezählt wird der Zeitpunkt kurz vor dem Losgehen, also eine Minute vor Beginn.
 */
export function startFor({ at, before, places, home }: { at: Date; before?: TravelBefore | null; places: TravelPlace[]; home: Point | null }): TravelStart | null {
  if (before && before.endsAt.getTime() <= at.getTime() && at.getTime() - before.endsAt.getTime() <= BEFORE_HOURS * 3600 * 1000)
    return { kind: 'before', name: before.title, point: before.point };
  const just = new Date(at.getTime() - 60 * 1000);
  const place = places.find((p) => isAt(p, just));
  if (place) return { kind: 'place', name: place.name, point: place.point };
  return home ? { kind: 'home', name: 'Zuhause', point: home } : null;
}

/** „Mo–Fr · 9–17 Uhr“ für die Liste; ohne Tage leer */
export function placeWhen(place: Pick<TravelPlace, 'weekdays' | 'from' | 'until' | 'everyOtherFrom'>, short: (day: number) => string): string {
  const days = [...(place.weekdays ?? [])].sort((a, b) => a - b);
  if (!days.length) return '';
  const run = days.every((d, i) => i === 0 || d === days[i - 1] + 1);
  const dayText = days.length === 7 ? 'täglich' : run && days.length > 2 ? `${short(days[0])}–${short(days[days.length - 1])}` : days.map(short).join(', ');
  const rhythm = place.everyOtherFrom ? `${dayText}, jede 2. Woche` : dayText;
  if (!place.from || !place.until) return rhythm;
  const hour = (v: string) => (v.endsWith(':00') ? String(Number(v.slice(0, 2))) : v.replace(/^0/, ''));
  return `${rhythm} · ${hour(place.from)}–${hour(place.until)} Uhr`;
}
