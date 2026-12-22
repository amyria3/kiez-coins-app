import { useSyncExternalStore } from 'react';

import { supabase } from '../lib/supabase';
import { localDate } from './reminders';
import { bumpRoutine } from './routineView';
import { t } from './texts';

/**
 * KI-Kater (Maria Arkadieff, 2026-12-22, Karte „Nur Helfer, kein Gespräch“): Die Person schreibt dem Kater in
 * „Meine Struktur“, die Edge Function `kater` ändert damit Aufgaben, Termine und Stapel. Eingabe über die Tastatur
 * („bauen jetzt aber erstmal mit der Tastatur“), Diktieren geht über das Mikrofon der Tastatur.
 *
 * Der Verlauf gilt für einen Tag und liegt nur im Speicher der App, nicht auf dem Gerät und nicht in der Datenbank.
 * Ist die Funktion nicht eingerichtet, im Notaus oder für die Person aus, verschwindet das Feld für diese Sitzung.
 */
export type KaterLine = { von: 'ich' | 'kater'; text: string };

/** `focused`: Die Person schreibt gerade. Solange sie schreibt oder auf die Antwort wartet, klappt die Stufe des Katers
 * nicht von selbst zu (`useQuietAfter` in calendar.tsx). */
type State = { day: string; lines: KaterLine[]; waiting: boolean; unavailable: boolean; focused: boolean };

let state: State = { day: localDate(), lines: [], waiting: false, unavailable: false, focused: false };
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

/** Neuer Tag, neuer Verlauf */
function current(): State {
  const today = localDate();
  if (state.day !== today) state = { ...state, day: today, lines: [] };
  return state;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useKaterChat(): State {
  return useSyncExternalStore(subscribe, current, current);
}

export const setKaterFocused = (focused: boolean) => set({ focused });

type Answer = { antwort?: string; geaendert?: boolean; grund?: string; error?: string };

/** Nachricht an den Kater; seine Antwort oder eine Meldung landet im Verlauf */
export async function sendToKater(text: string): Promise<void> {
  const message = text.trim();
  if (!message || current().waiting) return;
  const lines: KaterLine[] = [...current().lines, { von: 'ich', text: message }];
  set({ lines, waiting: true });
  let body: Answer | null = null;
  let offline = false;
  try {
    const { data, error } = await supabase.functions.invoke<Answer>('kater', { body: { verlauf: lines } });
    // Bei 4xx und 5xx steckt die Antwort im Fehler (FunctionsHttpError.context)
    body = data ?? ((await (error as { context?: Response } | null)?.context?.json?.().catch(() => null)) as Answer | null);
    offline = !body && !!error && (error as { name?: string }).name === 'FunctionsFetchError';
  } catch {
    offline = true;
  }
  if (body?.antwort) {
    set({ lines: [...lines, { von: 'kater', text: body.antwort }], waiting: false });
    if (body.geaendert) bumpRoutine();
    return;
  }
  if (body?.grund === 'nicht_eingerichtet' || body?.grund === 'notaus' || body?.error === 'aus') {
    // Ohne Kater-KI: das Feld verschwindet, die eigene Nachricht mit ihm
    set({ lines: current().lines.slice(0, -1), waiting: false, unavailable: true });
    return;
  }
  const reason =
    body?.grund === 'grenze'
      ? t('Für heute hast Du mir genug geschrieben. Morgen bin ich wieder für Dich da.')
      : offline
        ? t('Ich erreiche gerade kein Netz. Schreib mir wieder, wenn Du online bist.')
        : t('Da ist bei uns etwas schiefgegangen, ich komme gerade nicht an Deine Aufgaben.');
  set({ lines: [...lines, { von: 'kater', text: reason }], waiting: false });
}
