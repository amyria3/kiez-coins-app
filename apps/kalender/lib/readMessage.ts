import AsyncStorage from '@react-native-async-storage/async-storage';

import { checkFound, findEvents, type Found, type FoundEvent } from '@kiezcoins/daten/data/messageEvents';
import { createReminder, eraseReminder, isoWeekday, localDate } from '@kiezcoins/daten/data/reminders';
import { weekdayLong } from '@kiezcoins/daten/data/reminderText';
import { supabase } from '@kiezcoins/daten/lib/supabase';

/**
 * Wie der Kalender eine weitergeleitete Nachricht liest (Maria Arkadieff, 2026-12-29, 22:42): erst immer lokal, das
 * Ergebnis steht neben der Originalnachricht; passt es nicht, fragt die Person Claude. Keine Wahl vorab („wenn es
 * schon gespeichert ist, wieso sollte ich nochmal auswählen?“).
 */

/** Einmal bestätigt, dass Nachrichten an Anthropic gehen dürfen; vorher fragt die Seite */
const CLAUDE_OK = 'kalender.nachricht.claude-ok';

export async function loadClaudeOk(): Promise<boolean> {
  return (await AsyncStorage.getItem(CLAUDE_OK).catch(() => null)) === 'ja';
}

/** Widerruf in „Dein Konto“: Danach fragt die Seite wieder, bevor eine Nachricht an Claude geht (Art. 7 Abs. 3 DSGVO) */
export async function clearClaudeOk(): Promise<void> {
  await AsyncStorage.removeItem(CLAUDE_OK).catch(() => {});
}

export async function saveClaudeOk(): Promise<void> {
  await AsyncStorage.setItem(CLAUDE_OK, 'ja').catch(() => {});
}

/**
 * Lokal: feste Deutung auf dem Gerät (messageEvents.ts). Apples Modell auf dem iPhone kommt mit dem nächsten Build
 * dazu (modules/on-device-model), mit derselben Prüfung `checkFound`.
 */
export async function readLocally(text: string, now = new Date()): Promise<Found> {
  return findEvents(text, now);
}

/** Von Claude ausgewertet: Function `nachricht`, die nichts speichert. Wirft bei Störung oder Grenze. */
/**
 * „Mit Claude probieren“ zeigen. Function `nachricht` ausgerollt am 2026-12-29 nach Marias Ja (Karte, 23:47);
 * auf `false` stellen, falls sie abgeschaltet wird (Notaus `nachricht_ki` antwortet 503).
 */
export const CLAUDE_READY = true;

export async function readWithClaude(text: string, now = new Date()): Promise<Found> {
  const { data, error } = await supabase.functions.invoke('nachricht', {
    body: { text: text.slice(0, 6000), heute: localDate(now), wochentag: weekdayLong(isoWeekday(now)) },
  });
  if (error) throw error;
  const events = checkFound(((data as { termine?: Partial<FoundEvent>[] } | null)?.termine ?? []), text, now);
  return { events, past: 0 };
}

/** Speichert einen gefundenen Termin in „Mein Kalender“; die Nachricht steht als Beschreibung dabei */
export async function saveFound(e: FoundEvent): Promise<string | null> {
  return createReminder({
    want: e.title,
    description: e.text,
    onDate: e.onDate,
    atTime: e.atTime,
    untilTime: e.untilTime,
    place: e.place ?? '',
    phone: '',
    link: e.link ?? '',
  });
}

/** Rückgängig: ganz weg, wie nie angelegt (keine Spur in der Statistik) */
export const undoSaved = (id: string) => eraseReminder(id);
