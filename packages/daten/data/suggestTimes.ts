// Passende Zeit für Aufgaben ohne Uhrzeit (Blatt I, Maria Arkadieff, 2026-12-28). Der Kalender schlägt eine Uhrzeit
// vor, aus drei Dingen: wann Du die Aufgabe sonst erledigst, wo heute Zeit frei ist und wie lange sie dauert. Er schlägt
// nur vor, verschoben wird nichts von selbst. Gerechnet wird auf dem Gerät. Ohne Speicher, Netz und Texte, damit es sich
// ohne App testen lässt (tests/suggestTimes.test.ts).
import { isoWeekday } from './reminderDates';
import type { Daytime } from './reminders';

/** Ohne geschätzte Dauer gilt eine halbe Stunde (Blatt I: „Klavier üben · 30 Min.“) */
export const SUGGEST_DEFAULT_MINUTES = 30;
/** Erst ab so vielen Haken in derselben Art Tag (werktags oder Wochenende) zählt die Gewohnheit (Blatt I) */
export const MIN_HITS = 8;
/** Haken der letzten 90 Tage, neuere zählen mehr: Nach 30 Tagen zählt ein Haken halb */
export const HISTORY_DAYS = 90;
const HALF_LIFE_DAYS = 30;
/** Fenster, in dem die Haken meist liegen: zwei Stunden („Werktags meist 17 bis 19 Uhr“) */
const WINDOW_MINUTES = 120;
/** Ohne Ende gilt ein Termin eine Stunde, wie im Raster */
const BUSY_DEFAULT_MINUTES = 60;
/** Tageszeiten für „Passt am besten“, Minuten seit Mitternacht; wie im Raster */
export const DAYTIME_WINDOW: Record<Daytime, [number, number]> = { morning: [8 * 60, 12 * 60], midday: [12 * 60, 15 * 60], evening: [17 * 60, 21 * 60] };

/** Belegt: Termine mit Uhrzeit, davor die Fahrzeit; Fristen belegen nichts */
export type Busy = { start: number; end: number; title: string };

/** Woher der Vorschlag kommt, für „Warum diese Zeit?“ */
export type SuggestWhy =
  | { kind: 'habit'; weekend: boolean; from: number; to: number; hits: number; of: number }
  | { kind: 'daytime'; daytime: Daytime }
  | { kind: 'free' };

export type Suggestion = {
  /** Minuten seit Mitternacht */
  start: number;
  length: number;
  /** Dauer geschätzt oder angenommen */
  lengthGuessed: boolean;
  /** Bis hierhin ist frei (nächster Termin oder Feierabend) */
  freeUntil: number;
  /** Frei ab, für „Heute frei: 15:45 bis 19:30“ */
  freeFrom: number;
  /** Titel davor und danach („zwischen ‚Jonas abholen‘ und ‚Elternabend‘“) */
  between: { before?: string; after?: string };
  why: SuggestWhy;
};

export type SuggestInput = {
  key: string;
  /** Erinnerung, für die Haken */
  id: string;
  minutes?: number;
  daytimes?: Daytime[];
};

export const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const clockOf = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * Wann die Haken einer Aufgabe meist liegen, an Tagen derselben Art wie `day` (werktags oder Wochenende). Gezählt
 * werden nur Haken vor dem Feierabend: Spätere sind meist nachgetragen (36 Haken, 15 nach 21 Uhr, Befund 28.12.).
 * Gibt das Zweistundenfenster mit den meisten Haken zurück, oder `null` unter `MIN_HITS`.
 */
export function habitWindow(doneAt: string[], day: Date, end: number, now = day): { from: number; to: number; hits: number; of: number; weekend: boolean } | null {
  const weekend = isoWeekday(day) >= 6;
  const since = now.getTime() - HISTORY_DAYS * 86_400_000;
  const hits: { minute: number; weight: number }[] = [];
  for (const iso of doneAt) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()) || d.getTime() < since || d.getTime() > now.getTime()) continue;
    if (isoWeekday(d) >= 6 !== weekend) continue;
    const minute = d.getHours() * 60 + d.getMinutes();
    if (minute >= end) continue;
    hits.push({ minute, weight: 0.5 ** ((now.getTime() - d.getTime()) / 86_400_000 / HALF_LIFE_DAYS) });
  }
  if (hits.length < MIN_HITS) return null;
  let best: { from: number; score: number; count: number } | null = null;
  // Fenster auf volle Stunden: „17 bis 19 Uhr“. Bei Gleichstand das spätere, das mit der Stunde der Haken beginnt
  // (Haken um 17:10 liegen in 16–18 wie in 17–19; gemeint ist „ab 17 Uhr“).
  for (let from = 0; from + WINDOW_MINUTES <= 24 * 60; from += 60) {
    const inside = hits.filter((h) => h.minute >= from && h.minute < from + WINDOW_MINUTES);
    const score = inside.reduce((s, h) => s + h.weight, 0);
    if (!best || score > best.score + 1e-9 || (inside.length && Math.abs(score - best.score) <= 1e-9)) best = { from, score, count: inside.length };
  }
  if (!best || best.count === 0) return null;
  return { from: best.from, to: best.from + WINDOW_MINUTES, hits: best.count, of: hits.length, weekend };
}

/**
 * Vorschläge für den Tag: der Reihe nach, damit sich zwei Vorschläge nicht überlappen. Erst das Fenster der eigenen
 * Haken, dann „Passt am besten“, sonst die erste freie Lücke ab jetzt. Alles zwischen jetzt (auf die Viertelstunde
 * aufgerundet) und dem Feierabend. Passt nichts, bekommt der Eintrag keinen Vorschlag.
 */
export function suggestTimes(
  items: SuggestInput[],
  { day, from, end, busy, history = new Map() }: { day: Date; from: number; end: number; busy: Busy[]; history?: ReadonlyMap<string, string[]> },
  now = day,
): Map<string, Suggestion> {
  const out = new Map<string, Suggestion>();
  const start0 = Math.ceil(from / 15) * 15;
  const taken: Busy[] = [...busy];
  for (const item of items) {
    const length = item.minutes ?? SUGGEST_DEFAULT_MINUTES;
    const learned = habitWindow(history.get(item.id) ?? [], day, end, now);
    const tries: { lo: number; hi: number; why: SuggestWhy }[] = [];
    if (learned) tries.push({ lo: learned.from, hi: learned.to, why: { kind: 'habit', ...learned } });
    for (const d of item.daytimes ?? []) tries.push({ lo: DAYTIME_WINDOW[d][0], hi: DAYTIME_WINDOW[d][1], why: { kind: 'daytime', daytime: d } });
    tries.push({ lo: start0, hi: end, why: { kind: 'free' } });
    for (const { lo, hi, why } of tries) {
      // Im Fenster beginnen; die Aufgabe darf über sein Ende hinaus dauern, nicht über den Feierabend
      const at = freeStart(taken, Math.max(start0, lo), Math.min(hi, end), length, end);
      if (at === null) continue;
      const gap = gapAround(taken, at, at + length, start0, end);
      out.set(item.key, { start: at, length, lengthGuessed: item.minutes === undefined, ...gap, why });
      taken.push({ start: at, end: at + length, title: '' });
      break;
    }
  }
  return out;
}

/** Erster Beginn in Viertelstunden ab `lo` vor `hi`, an dem `length` Minuten frei sind und vor `end` enden */
function freeStart(taken: Busy[], lo: number, hi: number, length: number, end: number): number | null {
  for (let at = Math.ceil(lo / 15) * 15; at < hi && at + length <= end; at += 15) {
    if (!taken.some((b) => b.start < at + length && at < b.end)) return at;
  }
  return null;
}

/** Die freie Lücke um den Vorschlag, mit den Titeln davor und danach */
function gapAround(taken: Busy[], start: number, stop: number, from: number, end: number) {
  const before = taken.filter((b) => b.end <= start && b.title).sort((a, b) => b.end - a.end)[0];
  const after = taken.filter((b) => b.start >= stop && b.title).sort((a, b) => a.start - b.start)[0];
  const blockBefore = taken.filter((b) => b.end <= start).reduce((m, b) => Math.max(m, b.end), from);
  const blockAfter = taken.filter((b) => b.start >= stop).reduce((m, b) => Math.min(m, b.start), end);
  return {
    freeFrom: blockBefore,
    freeUntil: blockAfter,
    between: {
      ...(before && before.end === blockBefore ? { before: before.title } : {}),
      ...(after && after.start === blockAfter ? { after: after.title } : {}),
    },
  };
}

/** Belegte Zeit aus Zeilen mit Uhrzeit: Termine mit Ende oder einer Stunde, davor die Fahrzeit */
export function busyOf(rows: { time?: string; endTime?: string; until?: boolean; allDay?: boolean; cancelled?: boolean; title: string; travel?: number }[]): Busy[] {
  return rows
    .filter((r) => r.time && !r.until && !r.allDay && !r.cancelled)
    .map((r) => {
      const start = minutesOf(r.time as string);
      const end = r.endTime ? Math.max(minutesOf(r.endTime), start + 15) : start + BUSY_DEFAULT_MINUTES;
      return { start: start - (r.travel ?? 0), end, title: r.title };
    });
}
