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

/** Punkt auf der Karte; Zuhause ist auf drei Nachkommastellen gerundet (etwa 100 m, Migration 20261229001000) */
export type Point = { latitude: number; longitude: number };

/** Verkehrsmittel im Formular, in der Reihenfolge von Blatt G; „Zu Fuß“ dahinter (Maria Arkadieff, 2026-12-29: „oder eben den Fußweg“) */
export const TRAVEL_MODES: TravelMode[] = ['bike', 'transit', 'car', 'walk'];

/** Luftlinie in Kilometern */
export function airKm(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Geschätzte Fahrzeit ohne Routendienst (Entscheidung 2026-12-29: aus der Luftlinie Zuhause → Ort, angezeigt immer mit
 * „ca.“). Straßen sind etwa 1,3-mal so lang wie die Luftlinie; dazu übliche Stadtgeschwindigkeiten und bei Öffentlichen
 * und Auto feste Minuten für Weg zur Haltestelle, Warten und Parken. Auf 5 Minuten aufgerundet, mindestens 5.
 */
const SPEED: Record<TravelMode, { kmh: number; extra: number }> = {
  walk: { kmh: 4.8, extra: 0 },
  bike: { kmh: 15, extra: 0 },
  transit: { kmh: 20, extra: 8 },
  car: { kmh: 25, extra: 5 },
};
export function estimateMinutes(from: Point, to: Point, mode: TravelMode): number {
  const { kmh, extra } = SPEED[mode];
  const minutes = ((airKm(from, to) * 1.3) / kmh) * 60 + extra;
  return Math.min(600, Math.max(5, Math.ceil(minutes / 5) * 5));
}
