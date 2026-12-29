// Fahrzeit vor einem Termin (Blatt F, Maria Arkadieff, 2026-12-28): „Losfahren · 18 Min. mit Öffentlichen“ im Tag,
// gestrichelter Pfeil „18 Min.“ im Raster. Ohne Netz und Texte (tests/travel.test.ts); geladen in `travelTimes.ts`.
import type { DayRow } from './dayRows';

export type TravelMode = 'bike' | 'transit' | 'car' | 'walk';
export type Travel = { mode: TravelMode; minutes: number; estimated: boolean };
/** Art des Eintrags wie in `travel_times.entry_kind` */
export type TravelKind = 'reminder' | 'group' | 'calendar';

export const travelKey = (kind: TravelKind, id: string) => `${kind}:${id}`;

/** Welche Art eine Tageszeile in `travel_times` hat; Gemerktes hat keine Fahrzeit */
export function travelKindOf(row: Pick<DayRow, 'source'>): TravelKind | null {
  return row.source === 'reminder' ? 'reminder' : row.source === 'group' ? 'group' : row.source === 'event' ? 'calendar' : null;
}

/** Fahrzeit einer Zeile: nur mit Uhrzeit, keine Frist, nicht ganztägig, nicht vorbei */
export function travelOf(row: DayRow, all: ReadonlyMap<string, Travel>): Travel | undefined {
  const kind = travelKindOf(row);
  if (!kind || !row.time || row.until || row.allDay || row.past || row.cancelled) return undefined;
  return all.get(travelKey(kind, row.id));
}

/** Abfahrt „HH:MM“: Beginn minus Fahrzeit, am Tagesanfang nicht vor 00:00 */
export function leaveAt(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number);
  const at = Math.max(0, h * 60 + m - minutes);
  return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
}
