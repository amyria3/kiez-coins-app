// Laden für Habits und Stats; die Rechnung steht ohne Netz in habits.ts
import { supabase } from '../lib/supabase';
import { loadBreaks } from './habitBreaks';
import type { HabitDays } from './habits';
import { localDate } from './reminderDates';

/** Erledigte und ausgesetzte Tage der Habits von `from` bis heute, je Habit */
export async function loadHabitDays(ids: string[], from: string, to: string): Promise<HabitDays> {
  const empty: HabitDays = { done: new Map(), skipped: new Map(), breaks: [] };
  if (!ids.length) return empty;
  const [y, m, d] = from.split('-').map(Number);
  const [y2, m2, d2] = to.split('-').map(Number);
  const start = new Date(y, m - 1, d);
  const end = new Date(y2, m2 - 1, d2 + 1);
  const [doneRes, skipRes, breaks] = await Promise.all([
    supabase.from('reminder_done').select('reminder_id, done_at').in('reminder_id', ids).gte('done_at', start.toISOString()).lt('done_at', end.toISOString()),
    supabase.from('reminder_skipped').select('reminder_id, day').in('reminder_id', ids).gte('day', from).lte('day', to),
    loadBreaks(from, to),
  ]);
  empty.breaks = breaks;
  const add = (map: Map<string, Set<string>>, id: string, day: string) => map.set(id, (map.get(id) ?? new Set()).add(day));
  for (const r of (doneRes.data ?? []) as { reminder_id: string; done_at: string }[]) add(empty.done, r.reminder_id, localDate(new Date(r.done_at)));
  for (const r of (skipRes.data ?? []) as { reminder_id: string; day: string }[]) add(empty.skipped, r.reminder_id, r.day);
  return empty;
}

/**
 * Stats · Monat: Haken und Pausen der Habits im Monat und wie viele Aufgaben darin erledigt wurden. Nur eigene Haken
 * (`user_id`), denn in gemeinsamen Kalendern sieht man auch die der anderen.
 */
export async function loadMonth(me: string, habitIds: string[], days: string[]): Promise<{ habitDays: HabitDays; tasksDone: number; events: number }> {
  const from = days[0];
  const to = days[days.length - 1];
  const [y, m, d] = from.split('-').map(Number);
  const [y2, m2, d2] = to.split('-').map(Number);
  // Termine (Uhrzeit ohne „bis“, wie `kindOf`) aus der Tabelle, denn `loadReminders` lässt vergangene Tage weg
  const [habitDays, tasks, events] = await Promise.all([
    loadHabitDays(habitIds, from, to),
    supabase
      .from('reminder_done')
      .select('reminder_id')
      .eq('user_id', me)
      .gte('done_at', new Date(y, m - 1, d).toISOString())
      .lt('done_at', new Date(y2, m2 - 1, d2 + 1).toISOString()),
    supabase.from('reminders').select('id', { count: 'exact', head: true }).eq('user_id', me).gte('on_date', from).lte('on_date', to).not('at_time', 'is', null).is('until_time', null).is('archived_at', null),
  ]);
  const habits = new Set(habitIds);
  const tasksDone = ((tasks.data ?? []) as { reminder_id: string }[]).filter((r) => !habits.has(r.reminder_id)).length;
  return { habitDays, tasksDone, events: events.count ?? 0 };
}
