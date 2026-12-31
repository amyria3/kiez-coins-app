import { supabase } from '../lib/supabase';
import { travelKey, type Point, type Travel, type TravelKind, type TravelMode } from './travel';
import type { TravelPlace } from './travelStart';

type Row = { entry_kind: TravelKind; entry_id: string; mode: TravelMode; minutes: number; estimated: boolean };

/**
 * Meine Fahrzeiten (`travel_times`, Migration 20261229001000). Leer bei einem Fehler oder solange die Tabelle fehlt:
 * Der Kalender zeigt dann einfach keine.
 */
export async function loadTravelTimes(): Promise<Map<string, Travel>> {
  const { data, error } = await supabase.from('travel_times').select('entry_kind, entry_id, mode, minutes, estimated');
  if (error || !data) return new Map();
  return new Map((data as Row[]).map((r) => [travelKey(r.entry_kind, r.entry_id), { mode: r.mode, minutes: r.minutes, estimated: r.estimated }]));
}

/** Fahrzeit eines Eintrags; `null` ohne Eintrag, ohne Tabelle oder bei einem Fehler */
export async function loadTravelFor(kind: TravelKind, id: string): Promise<Travel | null> {
  const { data, error } = await supabase.from('travel_times').select('mode, minutes, estimated').eq('entry_kind', kind).eq('entry_id', id).maybeSingle();
  if (error || !data) return null;
  const r = data as Pick<Row, 'mode' | 'minutes' | 'estimated'>;
  return { mode: r.mode, minutes: r.minutes, estimated: r.estimated };
}

const saved = new Set<() => void>();

/**
 * Meldet jede gespeicherte oder entfernte Fahrzeit. Der Tag zeigt „Losgehen“ so gleich nach dem Speichern, auch wenn
 * das Formular am Desktop daneben offen bleibt und live speichert (Maria Arkadieff, 2026-12-30: „Sehe hier immer
 * noch keine Schätzung“). Gibt das Abmelden zurück.
 */
export function onTravelSaved(listener: () => void): () => void {
  saved.add(listener);
  return () => {
    saved.delete(listener);
  };
}
const announce = (ok: boolean) => {
  if (ok) saved.forEach((l) => l());
  return ok;
};

/** Speichert oder entfernt (`null`) die Fahrzeit eines Eintrags. Nur die Person selbst liest sie (RLS). */
export async function saveTravel(kind: TravelKind, id: string, travel: Travel | null, place?: string): Promise<boolean> {
  if (!travel) {
    const { error } = await supabase.from('travel_times').delete().eq('entry_kind', kind).eq('entry_id', id);
    return announce(!error);
  }
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return false;
  const { error } = await supabase
    .from('travel_times')
    .upsert(
      { user_id: auth.user.id, entry_kind: kind, entry_id: id, place: place?.trim() || null, mode: travel.mode, minutes: travel.minutes, estimated: travel.estimated },
      { onConflict: 'user_id,entry_kind,entry_id' },
    );
  return announce(!error);
}

/**
 * Vergisst alle geschätzten Fahrzeiten, eigene Minuten bleiben. Gespeichert ist nur die Schätzung, nicht ihr
 * Startpunkt: Fällt ein Startpunkt weg oder zieht um (Zuhause, ein Ort), passt keine Schätzung mehr sicher. Der Tag
 * zeigt dann kein altes „Losgehen“ mehr; öffnest Du den Eintrag, schätzt der Kalender neu (Simulator-Prüfung
 * 2026-12-31: „Losfahren“ blieb nach dem Entfernen von Zuhause stehen).
 */
async function forgetEstimates(): Promise<void> {
  const { error } = await supabase.from('travel_times').delete().eq('estimated', true);
  announce(!error);
}

/** Zuhause als gerundeter Punkt (etwa 100 m); `null` ohne Eintrag oder Tabelle */
export async function loadHome(): Promise<Point | null> {
  const { data, error } = await supabase.from('travel_home').select('latitude, longitude').maybeSingle();
  if (error || !data) return null;
  return { latitude: Number(data.latitude), longitude: Number(data.longitude) };
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const samePoint = (a: Point, b: Point) => round3(a.latitude) === round3(b.latitude) && round3(a.longitude) === round3(b.longitude);

/** Zuhause speichern (nur der gerundete Punkt, keine Adresse) oder mit `null` entfernen */
export async function saveHome(point: Point | null): Promise<boolean> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return false;
  if (!point) {
    const { error } = await supabase.from('travel_home').delete().eq('user_id', auth.user.id);
    if (!error) await forgetEstimates();
    return !error;
  }
  const before = await loadHome();
  const next = { latitude: round3(point.latitude), longitude: round3(point.longitude) };
  const { error } = await supabase.from('travel_home').upsert({ user_id: auth.user.id, ...next }, { onConflict: 'user_id' });
  if (!error && before && !samePoint(before, next)) await forgetEstimates();
  return !error;
}

type PlaceRow = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  weekdays: number[] | null;
  from_time: string | null;
  until_time: string | null;
  week_rhythm?: number | null;
  week_from?: string | null;
};
const hhmm = (v: string | null) => (v ? v.slice(0, 5) : undefined);

/** Deine Orte (`travel_places`, Migration 20261230000500), älteste zuerst; leer bei einem Fehler oder ohne Tabelle */
export async function loadPlaces(): Promise<TravelPlace[]> {
  // Jede zweite Woche seit Migration 20261230002000; ohne die Spalten noch einmal ohne sie
  const base = 'id, name, latitude, longitude, weekdays, from_time, until_time';
  const full = await supabase.from('travel_places').select(`${base}, week_rhythm, week_from`).order('created_at');
  const { data, error } = full.error ? await supabase.from('travel_places').select(base).order('created_at') : full;
  if (error || !data) return [];
  return (data as PlaceRow[]).map((r) => ({
    id: r.id,
    name: r.name,
    point: { latitude: Number(r.latitude), longitude: Number(r.longitude) },
    weekdays: r.weekdays?.length ? r.weekdays : undefined,
    from: hhmm(r.from_time),
    until: hhmm(r.until_time),
    everyOtherFrom: r.week_rhythm === 2 && r.week_from ? r.week_from : undefined,
  }));
}

/** Ort anlegen (ohne `id`) oder ändern; gespeichert wird nur der gerundete Punkt. Gibt die Kennung zurück oder `null`. */
export async function savePlace(place: Omit<TravelPlace, 'id'> & { id?: string }): Promise<string | null> {
  const row = {
    name: place.name.trim(),
    latitude: round3(place.point.latitude),
    longitude: round3(place.point.longitude),
    weekdays: place.weekdays?.length ? place.weekdays : null,
    from_time: place.weekdays?.length && place.from && place.until ? place.from : null,
    until_time: place.weekdays?.length && place.from && place.until ? place.until : null,
    week_rhythm: place.everyOtherFrom ? 2 : 1,
    week_from: place.everyOtherFrom ?? null,
    updated_at: new Date().toISOString(),
  };
  if (place.id) {
    const { data: old } = await supabase.from('travel_places').select('latitude, longitude').eq('id', place.id).maybeSingle();
    const { error } = await supabase.from('travel_places').update(row).eq('id', place.id);
    if (error) return null;
    // Umbenennen oder andere Tage lassen die Schätzungen stehen, ein anderer Punkt nicht
    if (old && !samePoint({ latitude: Number(old.latitude), longitude: Number(old.longitude) }, place.point)) await forgetEstimates();
    return place.id;
  }
  const { data, error } = await supabase.from('travel_places').insert(row).select('id').single();
  return error || !data ? null : (data as { id: string }).id;
}

/** Ort entfernen */
export async function removePlace(id: string): Promise<boolean> {
  const { error } = await supabase.from('travel_places').delete().eq('id', id);
  if (!error) await forgetEstimates();
  return !error;
}
