import type { Point } from './travel';

/**
 * Deine Orte (Maria Arkadieff, 2026-12-30: „Orte mit Tagen und Uhrzeit“): ein eigener Ort mit Namen, gerundetem Punkt
 * und auf Wunsch Wochentagen (1 = Montag) und Uhrzeiten. Bis vor von heißt über Mitternacht. Tabelle `travel_places`.
 */
export type TravelPlace = { id: string; name: string; point: Point; weekdays?: number[]; from?: string; until?: string };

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

/** Ist die Person zu diesem Zeitpunkt an diesem Ort? Ohne Tage gilt der Ort nie von selbst. */
export function isAt(place: TravelPlace, at: Date): boolean {
  if (!place.weekdays?.length) return false;
  const now = at.getHours() * 60 + at.getMinutes();
  if (!place.from || !place.until) return place.weekdays.includes(weekdayOf(at));
  const from = minutesOf(place.from);
  const until = minutesOf(place.until);
  if (from < until) return place.weekdays.includes(weekdayOf(at)) && now >= from && now < until;
  // Über Mitternacht: der Abend gehört zum Tag, an dem es anfängt, der Morgen zum Tag davor
  if (now >= from) return place.weekdays.includes(weekdayOf(at));
  if (now < until) return place.weekdays.includes(weekdayOf(new Date(at.getTime() - 24 * 3600 * 1000)));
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
export function placeWhen(place: Pick<TravelPlace, 'weekdays' | 'from' | 'until'>, short: (day: number) => string): string {
  const days = [...(place.weekdays ?? [])].sort((a, b) => a - b);
  if (!days.length) return '';
  const run = days.every((d, i) => i === 0 || d === days[i - 1] + 1);
  const dayText = days.length === 7 ? 'täglich' : run && days.length > 2 ? `${short(days[0])}–${short(days[days.length - 1])}` : days.map(short).join(', ');
  if (!place.from || !place.until) return dayText;
  const hour = (v: string) => (v.endsWith(':00') ? String(Number(v.slice(0, 2))) : v.replace(/^0/, ''));
  return `${dayText} · ${hour(place.from)}–${hour(place.until)} Uhr`;
}
