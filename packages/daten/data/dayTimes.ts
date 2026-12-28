import { supabase } from '../lib/supabase';
import { DAY_TIMES, type DayTimes } from './dayRows';

/**
 * Tagesbeginn und Feierabend des Kontos (Blatt M, Migration 20261229000500_dein_tag). Ohne Zeile, ohne Tabelle oder
 * ohne Netz gelten 08:00 und 21:00, damit der Tag nie leer bleibt.
 */
export async function loadDayTimes(): Promise<DayTimes> {
  const { data, error } = await supabase.from('routine_day').select('day_start, day_end').maybeSingle();
  const row = data as { day_start?: string; day_end?: string } | null;
  if (error || !row?.day_start || !row.day_end) return DAY_TIMES;
  return { start: row.day_start.slice(0, 5), end: row.day_end.slice(0, 5) };
}

export async function saveDayTimes(times: DayTimes): Promise<boolean> {
  const { error } = await supabase
    .from('routine_day')
    .upsert({ day_start: times.start, day_end: times.end, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  return !error;
}
