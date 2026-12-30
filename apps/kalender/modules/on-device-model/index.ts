import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { checkFound, type FoundEvent } from '@kiezcoins/daten/data/messageEvents';
import { checkGuess, promptFor, shortlist, type Guess, type Interpreter } from '../../lib/speechIntent';
import { MESSAGE_INSTRUCTIONS, messagePrompt } from '../../lib/messagePrompt';

type Native = {
  isAvailable(): Promise<boolean>;
  interpret(instructions: string, prompt: string): Promise<Guess | null>;
  /** Fehlt in Builds vor 2026-12-29 */
  readMessage?(instructions: string, prompt: string): Promise<Partial<FoundEvent>[] | null>;
};

// Fehlt in Builds ohne das Modul (Web, Android, alte Builds): dann gibt es nur die festen Sätze
const native = Platform.OS === 'ios' ? requireOptionalNativeModule<Native>('OnDeviceModel') : null;

/** Ob Apples Modell auf diesem iPhone bereitsteht (iOS 26, Apple Intelligence an, Sprache unterstützt) */
export async function onDeviceModelReady(): Promise<boolean> {
  try {
    return !!native && (await native.isAvailable());
  } catch {
    return false;
  }
}

/** Deutung mit Apples Modell auf dem Gerät, geprüft wie die festen Sätze; ohne Modell immer unklar */
export const onDeviceInterpreter: Interpreter = async (said, candidates, now) => {
  const list = shortlist(candidates, now);
  const { instructions, prompt } = promptFor(said, list, now);
  const guess = native ? await native.interpret(instructions, prompt) : null;
  if (!guess) return { kind: 'unclear', why: '' };
  return checkGuess(guess, list, now, said);
};

/**
 * Termine einer weitergeleiteten Nachricht mit Apples Modell auf dem Gerät, geprüft wie die feste Deutung. `null`: Das
 * Modell steht nicht bereit (oder der Build kennt `readMessage` noch nicht), dann liest die feste Deutung.
 */
export async function onDeviceMessageEvents(text: string, today: string, weekday: string, now: Date): Promise<FoundEvent[] | null> {
  if (!native?.readMessage || !(await onDeviceModelReady())) return null;
  try {
    const list = await native.readMessage(MESSAGE_INSTRUCTIONS, messagePrompt(text, today, weekday));
    if (!list) return null;
    // Leere Felder des Modells heißen „nicht genannt“
    const clean = list.map((e) => Object.fromEntries(Object.entries(e).filter(([, v]) => typeof v === 'string' && v.trim())) as Partial<FoundEvent>);
    return checkFound(clean, text, now);
  } catch {
    return null;
  }
}
