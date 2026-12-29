import { supabase } from '../lib/supabase';
import { travelKey, type Travel, type TravelKind, type TravelMode } from './travel';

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
