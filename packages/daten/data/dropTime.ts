// Vorschlag greifen und einschieben (Maria Arkadieff, 2026-12-29: „einschieben geht über greifen und schieben. Das
// animiert“). Wo die gezogene Zeile in der Liste landet, sagt, zu welcher Uhrzeit sie eingeschoben wird: zwischen dem,
// was darüber endet, und dem, was darunter beginnt. Ohne Speicher, Netz und Texte, damit es sich ohne App testen lässt
// (tests/dropTime.test.ts).
import { busyOf, minutesOf, SUGGEST_DEFAULT_MINUTES } from './suggestTimes';

type TimedRow = Parameters<typeof busyOf>[0][number];

/** Raster beim Ziehen, wie das Verschieben im Raster am Desktop (`TimeGrid`, 15 Minuten) */
export const DROP_STEP = 15;
/** Der früheste Platz einer Lücke beginnt auf fünf Minuten genau („frei ab 12:12“ wird 12:15) */
const FIRST_STEP = 5;

const ceilTo = (m: number, step: number) => Math.ceil(m / step) * step;

/**
 * Uhrzeit für eine Zeile, die zwischen `above` und `below` liegt. Sie bleibt dort, wo der Finger sie ablegt: nicht vor
 * dem Beginn des Eintrags darüber und vor dem Beginn des Eintrags darunter, sonst sortierte der Tag sie woandershin.
 * `fraction` (0 bis 1) ist, wie weit der Finger in der Lücke steht. Passt die Dauer in freie Zeit, wandert die Uhrzeit
 * dort in Viertelstunden mit dem Finger, oben gleich nach dem, was darüber endet. Passt sie nicht, legt die Person sie
 * bewusst über etwas anderes: Dann zählt nur die Reihenfolge, und `freeUntil` fehlt. `from`: frühestens (jetzt oder
 * Tagesbeginn), `end`: Feierabend.
 */
export function dropTime({
  above,
  below,
  length,
  from,
  end,
  fraction,
}: {
  above: TimedRow[];
  below: TimedRow[];
  length: number;
  from: number;
  end: number;
  fraction: number;
}): { start: number; freeUntil?: number } {
  const startOf = (r: TimedRow) => (r.time ? minutesOf(r.time) : null);
  const starts = (rows: TimedRow[]) => rows.map(startOf).filter((m): m is number => m !== null);
  // Reihenfolge: ab dem Beginn darüber, vor dem Beginn darunter
  const low = Math.max(from, ...starts(above));
  const freeFrom = Math.max(low, ...busyOf(above).map((b) => b.end));
  // Unter dem letzten Eintrag des Tages verlängert sich der Abend für heute (Maria Arkadieff, 2026-12-30: „oder der
  // Abend wird optional verlängert“): Die Aufgabe beginnt, wenn der darüber endet, auch nach Feierabend, bis Mitternacht
  const below0 = starts(below);
  const last = below0.length ? Math.min(Math.max(end, low), ...below0) : Math.min(24 * 60, Math.max(end, freeFrom + length));
  const high = Math.max(low, last);
  const freeUntil = Math.min(high, ...busyOf(below).map((b) => b.start));
  const room = freeUntil - freeFrom >= length;
  const first = Math.min(ceilTo(room ? freeFrom : low, FIRST_STEP), 24 * 60 - FIRST_STEP);
  // Ohne Platz: jede Viertelstunde vor dem Beginn darunter
  const latest = room ? freeUntil - length : high - 1;
  const steps = [Math.min(first, Math.max(low, latest))];
  for (let m = ceilTo(steps[0] + 1, DROP_STEP); m <= latest; m += DROP_STEP) steps.push(m);
  const at = Math.round(Math.min(1, Math.max(0, fraction)) * (steps.length - 1));
  return room ? { start: steps[at], freeUntil } : { start: steps[at] };
}

type SoftRow = { time?: string; endTime?: string; minutes?: number; suggestion?: { length: number } };

/** Wie lange ein weichender Eintrag dauert: Vorschlag, „bis …“ des Eingeschobenen, geschätzte Dauer, sonst 30 Min. */
const softLength = (r: SoftRow) =>
  r.suggestion?.length ?? (r.time && r.endTime && r.endTime > r.time ? minutesOf(r.endTime) - minutesOf(r.time) : (r.minutes ?? SUGGEST_DEFAULT_MINUTES));

/**
 * Alle, die für eine hineingeschobene Aufgabe weichen (Maria Arkadieff, 2026-12-30, „eins rein, dafür fliegt eins
 * raus“; danach zwei Einträge auf 20:45): jeder weiche Eintrag, der sich mit `start` bis `start + length` überschneidet,
 * nicht nur der erste, sonst bliebe eine Überlappung. Weich ist, was `soft` sagt: ein Vorschlag oder heute selbst
 * Eingeschobenes. Termine, feste Uhrzeiten und Habits mit eigener Uhrzeit weichen nie.
 */
export function yieldingRows<R extends SoftRow>(rows: R[], start: number, length: number, soft: (r: R) => boolean): R[] {
  return rows.filter((r) => {
    if (!r.time || !soft(r)) return false;
    const from = minutesOf(r.time);
    return from < start + length && from + softLength(r) > start;
  });
}

/**
 * Eine Aufgabe ohne Uhrzeit wird in den vollen Tag geschoben (Maria Arkadieff, 2026-12-30: „Ich sollte in der Lage
 * sein, eins reinzuschieben und dafür fliegt dann halt eins raus“). Es weicht der Vorschlag, mit dem sie sich zeitlich
 * überschneidet, der früheste zuerst. Termine, Eingeschobenes und Habits mit fester Uhrzeit weichen nie: Sie sind kein
 * Vorschlag. Ohne Überschneidung weicht nichts.
 */
export function yieldingRow<R extends { time?: string; suggestion?: { length: number } }>(rows: R[], start: number, length: number): R | undefined {
  return rows.find((r) => {
    if (!r.suggestion || !r.time) return false;
    const from = minutesOf(r.time);
    return from < start + length && from + r.suggestion.length > start;
  });
}
