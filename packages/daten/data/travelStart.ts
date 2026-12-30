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

/** Termin davor, bevor sein Ort als Punkt gesucht ist */
export type EntryBefore = { title: string; place: string; endsAt: Date };

/** Quellen für den Termin davor, wie der Kalender sie lädt (eigene Einträge, verbundene Kalender, gemeinsame Kalender) */
export type BeforeSources = {
  list: { id: string; want: string; onDate?: string; weekdays?: number[]; perWeek?: number; atTime?: string; untilTime?: string; place?: string }[];
  events: { id: string; title: string; start: string; end?: string; allDay: boolean; location?: string; status?: string }[];
  group?: { id: string; want: string; onDate?: string; weekdays?: number[]; atTime?: string; untilTime?: string; place?: string; people: { userId: string; answer: string }[] }[];
  me?: string | null;
};

/**
 * Wovon der Kalender den Weg rechnet: Termin davor, Ort für diese Zeit, Zuhause oder, wenn nichts davon passt, der Kiez
 * bzw. ein einmal eingetragener Ort (`area`, startArea.ts)
 */
export type TravelStart = { kind: 'before' | 'place' | 'home' | 'here' | 'area'; name: string; point: Point };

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

const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const atClock = (day: string, hhmm: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, Number(hhmm.slice(0, 2)), Number(hhmm.slice(3, 5)));
};
/** Steht ein Eintrag mit festem Tag oder festen Wochentagen an diesem Tag an? x-mal pro Woche hat keinen festen Tag. */
const onDay = (e: { onDate?: string; weekdays?: number[] }, day: string) =>
  e.onDate ? e.onDate === day : !!e.weekdays?.length && e.weekdays.includes(weekdayOf(atClock(day, '12:00')));
/** Ende eines Termins mit Uhrzeit: „bis“ bei „von … bis“, sonst der Beginn (ohne Ende verlässt man ihn frühestens dann) */
const endOf = (day: string, at: string, until?: string) => atClock(day, until && until > at ? until : at);

/**
 * Termin davor mit Ort (Deine Orte, Maria Arkadieff, 2026-12-30: der Weg zählt „vom Ort des Termins davor“): unter
 * allen Terminen des Tages, eigenen, aus verbundenen und aus gemeinsamen Kalendern, der zuletzt endende, der höchstens
 * 2 Stunden vor `startsAt` endet. Bis 2026-12-30 zählten nur verbundene Kalender. Fristen („bis“), Aufgaben ohne
 * Uhrzeit, abgesagte und ganztägige Termine zählen nicht, abgesagte gemeinsame Einträge („Kann nicht“) auch nicht.
 * `skip`: der Termin selbst (id und Ort); ein Termin am selben Ort ist kein Weg.
 */
export function entryBefore(startsAt: Date, { list, events, group = [], me }: BeforeSources, skip: { id?: string; place?: string } = {}): EntryBefore | null {
  const day = dayOf(startsAt);
  const here = skip.place?.trim() ?? '';
  const found: EntryBefore[] = [];
  for (const r of list)
    if (r.id !== skip.id && r.atTime && r.place?.trim() && !r.perWeek && onDay(r, day))
      found.push({ title: r.want, place: r.place.trim(), endsAt: endOf(day, r.atTime, r.untilTime) });
  for (const e of events)
    if (e.id !== skip.id && !e.allDay && e.status !== 'cancelled' && e.location?.trim() && dayOf(new Date(e.start)) === day)
      found.push({ title: e.title, place: e.location.trim(), endsAt: new Date(e.end ?? e.start) });
  for (const g of group) {
    const mine = !g.people.length || g.people.some((p) => p.userId === me && p.answer !== 'no');
    if (g.id !== skip.id && g.atTime && g.place?.trim() && mine && onDay(g, day))
      found.push({ title: g.want, place: g.place.trim(), endsAt: endOf(day, g.atTime, g.untilTime) });
  }
  const begins = startsAt.getTime();
  return (
    found
      .filter((x) => x.place !== here && x.endsAt.getTime() <= begins && begins - x.endsAt.getTime() <= BEFORE_HOURS * 3600 * 1000)
      .sort((a, b) => b.endsAt.getTime() - a.endsAt.getTime())[0] ?? null
  );
}

/**
 * Startpunkt für einen Termin, der um `at` beginnt: der Ort des Termins davor, wenn er höchstens 2 Stunden vorher
 * endet; sonst der Ort, an dem die Person zu dieser Zeit ist (bei mehreren der zuerst eingetragene); sonst Zuhause;
 * sonst der Standort jetzt (wenn eingeschaltet); sonst Kiez oder eingetragener Ort. Ohne alles `null`. Gezählt wird der Zeitpunkt kurz vor dem Losgehen, also eine Minute vor Beginn.
 */
export function startFor({
  at,
  before,
  places,
  home,
  here,
  area,
}: {
  at: Date;
  before?: TravelBefore | null;
  places: TravelPlace[];
  home: Point | null;
  /** Standort jetzt, nur bei „Standort beim Schätzen nutzen“ und einem Termin in den nächsten 12 Stunden */
  here?: Point | null;
  /** Letzte Stufe: Kiez aus dem Profil oder ein einmal eingetragener Ort (Maria Arkadieff, 2026-12-30) */
  area?: { name: string; point: Point } | null;
}): TravelStart | null {
  if (before && before.endsAt.getTime() <= at.getTime() && at.getTime() - before.endsAt.getTime() <= BEFORE_HOURS * 3600 * 1000)
    return { kind: 'before', name: before.title, point: before.point };
  const just = new Date(at.getTime() - 60 * 1000);
  const place = places.find((p) => isAt(p, just));
  if (place) return { kind: 'place', name: place.name, point: place.point };
  if (home) return { kind: 'home', name: 'Zuhause', point: home };
  if (here) return { kind: 'here', name: 'Hier', point: here };
  return area ? { kind: 'area', name: area.name, point: area.point } : null;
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
