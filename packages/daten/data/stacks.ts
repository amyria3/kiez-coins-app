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

/** Legt eine Erinnerung auf einen Stapel oder nimmt sie mit `null` herunter */
export async function moveToStack(reminderId: string, stackId: string | null): Promise<boolean> {
  const { error } = await supabase.from('reminders').update({ stack_id: stackId }).eq('id', reminderId);
  return !error;
}
