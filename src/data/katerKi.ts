import { useSyncExternalStore } from 'react';

import { supabase } from '../lib/supabase';
import { localDate } from './reminders';
import { bumpRoutine } from './routineView';
import type { KaterAction } from './kater';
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
 * nicht von selbst zu (`useQuietAfter` in calendar.tsx). `aktion`: Bewegung zur letzten Antwort (nur im Gespräch). */
type State = {
  day: string;
  /** Zeitpunkt der letzten Nachricht, für das Gespräch auf der Kater-Seite */
  lastAt: number;
  lines: KaterLine[];
  waiting: boolean;
  unavailable: boolean;
  focused: boolean;
  aktion?: KaterAction;
  /** Zählt jede Antwort des Katers mit, damit die Bühne die Bewegung neu abspielt */
  take: number;
};

/**
 * Wie die App den Kater anspricht (Edge Function `kater`, Feld `modus`): `helfer` in „Meine Struktur“ ändert Aufgaben
 * und Termine, `gespraech` auf der Kater-Seite plaudert als Figur aus dem Kater-Kanon (Maria Arkadieff, 2026-12-22:
 * „Ich will eigentlich, dass man mit ihm sprechen kann“). Jeder Modus hat seinen eigenen Verlauf; ein weiterer Modus
 * ist ein weiterer Eintrag hier und in der Function.
 */
export type KaterModus = 'helfer' | 'gespraech';

type Answer = { antwort?: string; aktion?: string; geaendert?: boolean; grund?: string; error?: string };

/** So lange bleibt das Gespräch auf der Kater-Seite nach der letzten Nachricht */
const TALK_KEEP_MS = 12 * 60 * 60 * 1000;

const AKTIONEN: readonly KaterAction[] = ['fegen', 'winken', 'brille', 'stampfen'];

function createChat(modus: KaterModus) {
  let state: State = { day: localDate(), lastAt: 0, lines: [], waiting: false, unavailable: false, focused: false, take: 0 };
  const listeners = new Set<() => void>();
  const set = (next: Partial<State>) => {
    state = { ...state, ...next };
    listeners.forEach((l) => l());
  };
  /**
   * Helfer: neuer Tag, neuer Verlauf. Gespräch: Es verschwindet 12 Stunden nach der letzten Nachricht, mit ihm alles,
   * was der Kater über das Gesicht erfahren hat (Maria Arkadieff, 2026-12-22: „die Unterhaltung wird nach 12h oder so
   * automatisiert gelöscht“). Gespeichert wird der Verlauf ohnehin nur im Speicher der App.
   */
  const current = (): State => {
    const today = localDate();
    const stale = modus === 'gespraech' ? state.lines.length > 0 && Date.now() - state.lastAt > TALK_KEEP_MS : state.day !== today;
    if (stale) state = { ...state, day: today, lines: [], aktion: undefined };
    return state;
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const use = () => useSyncExternalStore(subscribe, current, current);
  const setFocused = (focused: boolean) => set({ focused });

  /** Nachricht an den Kater; seine Antwort oder eine Meldung landet im Verlauf */
  async function send(text: string): Promise<void> {
    const message = text.trim();
    if (!message || current().waiting) return;
    const lines: KaterLine[] = [...current().lines, { von: 'ich', text: message }];
    set({ lines, waiting: true, lastAt: Date.now() });
    let body: Answer | null = null;
    let offline = false;
    try {
      const { data, error } = await supabase.functions.invoke<Answer>('kater', { body: { verlauf: lines, modus } });
      // Bei 4xx und 5xx steckt die Antwort im Fehler (FunctionsHttpError.context)
      body = data ?? ((await (error as { context?: Response } | null)?.context?.json?.().catch(() => null)) as Answer | null);
      offline = !body && !!error && (error as { name?: string }).name === 'FunctionsFetchError';
    } catch {
      offline = true;
    }
    if (body?.antwort) {
      const aktion = AKTIONEN.find((a) => a === body.aktion);
      set({ lines: [...lines, { von: 'kater', text: body.antwort }], waiting: false, aktion, take: state.take + 1 });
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
          : modus === 'helfer'
            ? t('Da ist bei uns etwas schiefgegangen, ich komme gerade nicht an Deine Aufgaben.')
            : t('Da ist bei uns etwas schiefgegangen. Ich mach kurz ein Nickerchen, versuch es gleich noch einmal.');
    set({ lines: [...lines, { von: 'kater', text: reason }], waiting: false, aktion: 'brille', take: state.take + 1 });
  }
  return { use, setFocused, send };
}

const chats: Record<KaterModus, ReturnType<typeof createChat>> = {
  helfer: createChat('helfer'),
  gespraech: createChat('gespraech'),
};

/**
 * Der Kater in den Chats (Maria Arkadieff, 2026-12-23): `/chat/kater` zeigt am Desktop das Gespräch rechts neben der
 * Liste. Keine Profil-id, eine uuid kann nie so heißen.
 */
export const KATER_CHAT_ID = 'kater';

/** Verlauf eines Modus, Vorgabe der Helfer in „Meine Struktur“ */
export function useKaterChat(modus: KaterModus = 'helfer'): State {
  return chats[modus].use();
}
export const setKaterFocused = (focused: boolean, modus: KaterModus = 'helfer') => chats[modus].setFocused(focused);
export const sendToKater = (text: string, modus: KaterModus = 'helfer') => chats[modus].send(text);

/**
 * „Erzähl mir was“ auf /cat (Maria Arkadieff, 2026-12-23): fragt das Gesprächsmodell nach einer spannenden oder
 * drolligen Tatsache aus Anthropologie oder Kulturgeschichte. Die Marke erkennt die Regel ERZAEHL in der Function.
 */
export const TELL_MARK = '[Erzähl mir was]';
export const TELL_MESSAGE = `${TELL_MARK} Erzähl mir etwas Spannendes oder Drolliges aus Anthropologie oder Kulturgeschichte.`;

/**
 * So steht eine eigene Nachricht im Verlauf: Nachrichten, die die App mit einer Marke schickt („[Kamera] …“,
 * „[Erzähl mir was] …“), zeigen nur, worauf die Person getippt hat.
 */
export function lineLabel(text: string): string {
  if (text.startsWith('[Kamera]')) return 'Gesicht gezeigt';
  if (text.startsWith(TELL_MARK)) return 'Erzähl mir was';
  return text;
}

/**
 * Verlauf auf der Kater-Seite: alles vor dem laufenden Wechsel. Die letzte eigene Nachricht und seine Antwort darauf
 * stehen nicht im Verlauf, die Antwort zeigt die Sprechblase über dem Kater (Maria Arkadieff, 2026-12-22: eigene
 * Nachricht über der Eingabe „muss nicht sein“; 2026-12-23: „we dont see at all what the conversation is“).
 */
export function earlierLines(lines: KaterLine[]): KaterLine[] {
  for (let i = lines.length - 1; i >= 0; i--) if (lines[i].von === 'ich') return lines.slice(0, i);
  return [];
}
