import { supabase } from '../lib/supabase';
import { travelKey, type Point, type Travel, type TravelKind, type TravelMode } from './travel';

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

/** Speichert oder entfernt (`null`) die Fahrzeit eines Eintrags. Nur die Person selbst liest sie (RLS). */
export async function saveTravel(kind: TravelKind, id: string, travel: Travel | null, place?: string): Promise<boolean> {
  if (!travel) {
    const { error } = await supabase.from('travel_times').delete().eq('entry_kind', kind).eq('entry_id', id);
    return !error;
  }
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return false;
  const { error } = await supabase
    .from('travel_times')
    .upsert(
      { user_id: auth.user.id, entry_kind: kind, entry_id: id, place: place?.trim() || null, mode: travel.mode, minutes: travel.minutes, estimated: travel.estimated },
      { onConflict: 'user_id,entry_kind,entry_id' },
    );
  return !error;
}

/** Zuhause als gerundeter Punkt (etwa 100 m); `null` ohne Eintrag oder Tabelle */
export async function loadHome(): Promise<Point | null> {
  const { data, error } = await supabase.from('travel_home').select('latitude, longitude').maybeSingle();
  if (error || !data) return null;
  return { latitude: Number(data.latitude), longitude: Number(data.longitude) };
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Zuhause speichern (nur der gerundete Punkt, keine Adresse) oder mit `null` entfernen */
export async function saveHome(point: Point | null): Promise<boolean> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return false;
  if (!point) {
    const { error } = await supabase.from('travel_home').delete().eq('user_id', auth.user.id);
    return !error;
  }
  const { error } = await supabase
    .from('travel_home')
    .upsert({ user_id: auth.user.id, latitude: round3(point.latitude), longitude: round3(point.longitude) }, { onConflict: 'user_id' });
  return !error;
}
