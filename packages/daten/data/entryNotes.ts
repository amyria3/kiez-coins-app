// Eigene Notiz zu einem Termin (Blatt G „Nur für Dich“, Maria Arkadieff, 2026-12-28): auch an Terminen aus Google und
// an Einträgen gemeinsamer Kalender. Tabelle `entry_notes` (Migration 20261229002000), nur für die Person selbst.
import { supabase } from '../lib/supabase';
import type { TravelKind } from './travel';

/** Höchstlänge wie in der Tabelle */
export const NOTE_MAX = 2000;

/** Notiz zum Eintrag, leer ohne Notiz; `null` ohne Netz oder Tabelle */
export async function loadEntryNote(kind: TravelKind, id: string): Promise<string | null> {
  const { data, error } = await supabase.from('entry_notes').select('note').eq('entry_kind', kind).eq('entry_id', id).maybeSingle();
  if (error) return null;
  return (data as { note?: string } | null)?.note ?? '';
}

/** Speichert die Notiz; leer löscht sie. `false`, wenn es nicht geklappt hat. */
export async function saveEntryNote(kind: TravelKind, id: string, note: string): Promise<boolean> {
  const text = note.trim().slice(0, NOTE_MAX);
  if (!text) {
    const { error } = await supabase.from('entry_notes').delete().eq('entry_kind', kind).eq('entry_id', id);
    return !error;
  }
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return false;
  const { error } = await supabase
    .from('entry_notes')
    .upsert({ user_id: auth.user.id, entry_kind: kind, entry_id: id, note: text, updated_at: new Date().toISOString() }, { onConflict: 'user_id,entry_kind,entry_id' });
  return !error;
}
