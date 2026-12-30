import { supabase } from '@kiezcoins/daten/lib/supabase';

/**
 * Stapel (Daria, 2026-11-30: „Ich möchte Erinnerungen an mich, To-dos mit Fälligkeit oder ohne, einmalige Aufgaben in
 * Stapeln ablegen“). Ein Stapel ist eine benannte Sammlung eigener einmaliger Erinnerungen, nur für die Person selbst.
 * Tabelle `reminder_stacks`, Spalte `reminders.stack_id` (Migration 20261130000300). Die Anordnung auf der Seite macht
 * `stackShelf` in `stackView.ts`.
 */
export type Stack = { id: string; name: string; createdAt: string };

/** Höchstlänge des Namens, wie in der Datenbank */
export const STACK_NAME_MAX = 40;

/** Eigene Stapel, älteste zuerst. `null`, wenn es die Tabelle nicht gibt oder etwas schiefgeht: Dann zeigt die App keine. */
export async function loadStacks(): Promise<Stack[] | null> {
  const { data, error } = await supabase.from('reminder_stacks').select('id, name, created_at').order('created_at');
  if (error || !data) return null;
  return (data as { id: string; name: string; created_at: string }[]).map((s) => ({ id: s.id, name: s.name, createdAt: s.created_at }));
}

/** Legt einen Stapel an und gibt ihn zurück, `null` bei Fehlern */
export async function createStack(name: string): Promise<Stack | null> {
  const { data, error } = await supabase.from('reminder_stacks').insert({ name: name.trim() }).select('id, name, created_at').single();
  if (error || !data) return null;
  const s = data as { id: string; name: string; created_at: string };
  return { id: s.id, name: s.name, createdAt: s.created_at };
}

export async function renameStack(id: string, name: string): Promise<boolean> {
  const { error } = await supabase.from('reminder_stacks').update({ name: name.trim() }).eq('id', id);
  return !error;
}

/** Löscht den Stapel. Seine Erinnerungen bleiben als einzelne Karten (`on delete set null`). */
export async function deleteStack(id: string): Promise<boolean> {
  const { error } = await supabase.from('reminder_stacks').delete().eq('id', id);
  return !error;
}

/**
 * Stapel samt seinen Aufgaben löschen, wie im Kalender (Maria, 2026-12-30: „auch die eingeplanten Aufgaben müssen
 * verschwinden … und auch da gern Rückgängig“). Die Aufgaben enden wie „Löschen“ an der Karte (`ended_as` deleted),
 * dann geht der Stapel. `restoreStackWithTasks` holt beides zurück. KiezCoins nutzt weiter `deleteStack`.
 */
export async function deleteStackWithTasks(stack: Stack, taskIds: string[]): Promise<boolean> {
  if (taskIds.length) {
    const { error } = await supabase.from('reminders').update({ archived_at: new Date().toISOString(), ended_as: 'deleted' }).in('id', taskIds);
    if (error) return false;
  }
  return deleteStack(stack.id);
}

/** Rückgängig zu `deleteStackWithTasks`: derselbe Stapel (id, Name, Platz) und seine Aufgaben wieder darauf */
export async function restoreStackWithTasks(stack: Stack, taskIds: string[]): Promise<boolean> {
  const { error } = await supabase.from('reminder_stacks').insert({ id: stack.id, name: stack.name, created_at: stack.createdAt });
  if (error && error.code !== '23505') return false;
  if (!taskIds.length) return true;
  const back = await supabase.from('reminders').update({ archived_at: null, ended_as: null, stack_id: stack.id }).in('id', taskIds);
  return !back.error;
}

/** Legt eine Erinnerung auf einen Stapel oder nimmt sie mit `null` herunter */
export async function moveToStack(reminderId: string, stackId: string | null): Promise<boolean> {
  const { error } = await supabase.from('reminders').update({ stack_id: stackId }).eq('id', reminderId);
  return !error;
}
