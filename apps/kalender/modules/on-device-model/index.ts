import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { checkGuess, promptFor, shortlist, type Guess, type Interpreter } from '../../lib/speechIntent';

type Native = {
  isAvailable(): Promise<boolean>;
  interpret(instructions: string, prompt: string): Promise<Guess | null>;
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
