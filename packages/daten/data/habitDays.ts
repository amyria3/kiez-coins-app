// Laden für Habits und Stats; die Rechnung steht ohne Netz in habits.ts
import { supabase } from '../lib/supabase';
import type { HabitDays } from './habits';
import { localDate } from './reminderDates';

/** Erledigte und ausgesetzte Tage der Habits von `from` bis heute, je Habit */
export async function loadHabitDays(ids: string[], from: string, to: string): Promise<HabitDays> {
  const empty: HabitDays = { done: new Map(), skipped: new Map() };
  if (!ids.length) return empty;
  const [y, m, d] = from.split('-').map(Number);
  const [y2, m2, d2] = to.split('-').map(Number);
  const start = new Date(y, m - 1, d);
  const end = new Date(y2, m2 - 1, d2 + 1);
  const [doneRes, skipRes] = await Promise.all([
    supabase.from('reminder_done').select('reminder_id, done_at').in('reminder_id', ids).gte('done_at', start.toISOString()).lt('done_at', end.toISOString()),
    supabase.from('reminder_skipped').select('reminder_id, day').in('reminder_id', ids).gte('day', from).lte('day', to),
  ]);
  const add = (map: Map<string, Set<string>>, id: string, day: string) => map.set(id, (map.get(id) ?? new Set()).add(day));
  for (const r of (doneRes.data ?? []) as { reminder_id: string; done_at: string }[]) add(empty.done, r.reminder_id, localDate(new Date(r.done_at)));
  for (const r of (skipRes.data ?? []) as { reminder_id: string; day: string }[]) add(empty.skipped, r.reminder_id, r.day);
  return empty;
}
