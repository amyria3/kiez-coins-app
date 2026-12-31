import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@kiezcoins/daten/lib/supabase';
import { checkGuess, claudeRequest, type Candidate, type Guess, type Intent, type LastChange } from './speechIntent';

/**
 * Sprechen mit Claude (Maria Arkadieff, 2026-12-30: „Ja.“ auf die Frage, ob der gesprochene Satz mit Titel und Zeit
 * passender Termine nach einmaliger Zustimmung der Person an Anthropic gehen darf). Ohne Zustimmung geht nichts weg;
 * das Fenster fragt erst, wenn ein Satz auf dem Gerät offen bleibt (der günstige Moment, nie von selbst). Auch nach der
 * Zustimmung geht ein Satz nur mit dem Knopf „Von Claude auswerten lassen“ weg (2026-12-30).
 */

/** Einmal zugestimmt, auf diesem Gerät; Widerruf unter Dein Konto › Sprechen */
const CLAUDE_OK = 'kalender.sprechen.claude-ok';

/** Auf `false` stellen, falls die Function `sprache` abgeschaltet wird (Notaus `sprache_ki` antwortet ohnehin 503) */
export const SPEECH_CLAUDE_READY = true;

export async function loadSpeechClaudeOk(): Promise<boolean> {
  return (await AsyncStorage.getItem(CLAUDE_OK).catch(() => null)) === 'ja';
}

export async function saveSpeechClaudeOk(): Promise<void> {
  await AsyncStorage.setItem(CLAUDE_OK, 'ja').catch(() => {});
}

/** Widerruf so leicht wie die Zustimmung (Art. 7 Abs. 3 DSGVO) */
export async function clearSpeechClaudeOk(): Promise<void> {
  await AsyncStorage.removeItem(CLAUDE_OK).catch(() => {});
}

/** Wortlaut der Zustimmung, gebaut wie bei „Aus einer Nachricht“; die Frist wie in src/data/legal.ts (Koordinator, 2026-12-30) */
export const CLAUDE_CONSENT =
  'Diesen Satz versteht das Telefon nicht sicher. Claude kann frei gesprochene Sätze und Korrekturen deuten. Um den Satz auswerten zu können, schickt KiezCoins ihn mit Titel und Zeit passender Termine an Anthropic, den Anbieter von Claude. Die Aufnahme bleibt auf Deinem Gerät. KiezCoins speichert den Satz nicht, Anthropic löscht ihn in der Regel nach 30 Tagen.';

/** Fragt die Function `sprache`; die Antwort prüft `checkGuess` wie die von Apples Modell. Wirft bei Störung. */
export async function interpretWithClaude(said: string, candidates: Candidate[], now: Date, last: LastChange | null): Promise<Intent> {
  const { list, body } = claudeRequest(said, candidates, now, last);
  const { data, error } = await supabase.functions.invoke('sprache', { body });
  if (error) throw error;
  return checkGuess((data ?? { kind: 'unclear', entry: -1 }) as Guess, list, now, said, last);
}
