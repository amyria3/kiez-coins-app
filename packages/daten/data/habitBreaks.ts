// Laden und Speichern von krank, Reise und Besuch (`habit_breaks`); die Rechnung steht ohne Netz in breaks.ts
import { supabase } from '../lib/supabase';
import { BREAK_REASONS, endedBreak, type BreakReason, type HabitBreak } from './breaks';

type Row = { id: string; reason: string; from_date: string; until_date: string };

/** Eigene Pausen, die `from` bis `to` berühren. Bei einem Fehler leer: dann zählt alles wie ohne Pause. */
export async function loadBreaks(from: string, to: string): Promise<HabitBreak[]> {
  const { data, error } = await supabase.from('habit_breaks').select('id, reason, from_date, until_date').lte('from_date', to).gte('until_date', from);
  if (error || !data) return [];
  return (data as Row[])
    .filter((r) => (BREAK_REASONS as readonly string[]).includes(r.reason))
    .map((r) => ({ id: r.id, reason: r.reason as BreakReason, from: r.from_date, until: r.until_date }));
}

/** Pause anlegen, z. B. krank nur heute oder Reise bis zu einem Tag. `false`, wenn es nicht gespeichert ist. */
export async function startBreak(reason: BreakReason, from: string, until: string): Promise<boolean> {
  const { error } = await supabase.from('habit_breaks').insert({ reason, from_date: from, until_date: until < from ? from : until });
  return !error;
}

/** Pause ab heute beenden; vergangene Tage bleiben stehen (`endedBreak`) */
export async function endBreak(b: HabitBreak, today: string): Promise<boolean> {
  const next = endedBreak(b, today);
  const { error } = next
    ? await supabase.from('habit_breaks').update({ until_date: next.until }).eq('id', b.id)
    : await supabase.from('habit_breaks').delete().eq('id', b.id);
  return !error;
}

/** Die Pause, die heute gilt, ab heute beenden (Menü „Pause beenden“) */
export async function endBreakToday(today: string): Promise<boolean> {
  const breaks = await loadBreaks(today, today);
  const current = breaks.filter((b) => b.from <= today && today <= b.until);
  if (!current.length) return true;
  const results = await Promise.all(current.map((b) => endBreak(b, today)));
  return results.every(Boolean);
}
