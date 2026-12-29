import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { supabase } from '@kiezcoins/daten/lib/supabase';
import { localDate } from '@kiezcoins/daten/data/reminders';
import { bumpRoutine } from './routineView';
import type { KaterAction } from './kater';
import { t } from '@kiezcoins/sprache/texts';
import { grenzeAus, grenzeText } from '@kiezcoins/daten/lib/grenze';

/**
 * KI-Kater (Maria Arkadieff, 2026-12-22, Karte „Nur Helfer, kein Gespräch“): Die Person schreibt dem Kater in
 * „Meine Struktur“, die Edge Function `kater` ändert damit Aufgaben, Termine und Stapel. Eingabe über die Tastatur
 * („bauen jetzt aber erstmal mit der Tastatur“), Diktieren geht über das Mikrofon der Tastatur.
 *
 * Der Verlauf gilt für einen Tag und liegt nur im Speicher der App, nicht in der Datenbank. Das Gespräch auf der
 * Kater-Seite liegt zusätzlich auf dem Gerät, je Konto, und ist nach 12 Stunden ohne Nachricht gelöscht (Maria
 * Arkadieff, 2026-12-24, Karte „Auf dem Gerät speichern“: Es soll wie ein normaler Chat wirken, auch nach dem Neuladen).
 * Ist die Funktion nicht eingerichtet, im Notaus oder für die Person aus, verschwindet das Feld für diese Sitzung.
 */
export type KaterLine = { von: 'ich' | 'kater'; text: string; ungelesen?: boolean };

/**
 * Kater offline (Maria Arkadieff, 2026-12-23: „Danach ist er offline und nimmt keine Nachrichten an, sie werden als
 * ungelesen angezeigt“): Ist das Guthaben bei Anthropic aufgebraucht, meldet die Function `{ grund: 'guthaben' }`.
 * Eigene Nachrichten bleiben dann als ungelesen stehen, die App schickt sie alle fünf Minuten noch einmal; kommt er
 * zurück, antwortet er auf alles auf einmal. Gilt für beide Modi zugleich, es ist dasselbe Konto. Vor der ersten
 * Nachricht fragt die App `kater_online()` (Migration 20261223000900); ohne die Funktion gilt er als online.
 */
let offline = false;
const offlineListeners = new Set<() => void>();
const setOffline = (next: boolean) => {
  if (offline === next) return;
  offline = next;
  offlineListeners.forEach((l) => l());
};
const subscribeOffline = (l: () => void) => {
  offlineListeners.add(l);
  return () => {
    offlineListeners.delete(l);
  };
};
const RETRY_MS = 5 * 60 * 1000;

/** Eigene Nachrichten nach der letzten Antwort des Katers als ungelesen markieren */
export function markUnread(lines: KaterLine[]): KaterLine[] {
  let i = lines.length;
  while (i > 0 && lines[i - 1].von === 'ich') i--;
  return lines.map((l, j) => (j >= i ? { ...l, ungelesen: true } : l));
}
let lastStatusCheck = 0;
/** Fragt höchstens alle fünf Minuten, ob der Kater online ist */
export function checkKaterOnline(): void {
  if (Date.now() - lastStatusCheck < RETRY_MS) return;
  lastStatusCheck = Date.now();
  void Promise.resolve(supabase.rpc('kater_online'))
    .then(({ data, error }) => {
      if (!error && typeof data === 'boolean') setOffline(!data);
    })
    .catch(() => {});
}
/** true, solange der Kater ohne Guthaben offline ist */
export function useKaterOffline(): boolean {
  useEffect(checkKaterOnline, []);
  return useSyncExternalStore(subscribeOffline, () => offline, () => offline);
}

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
    if (modus === 'gespraech' && ('lines' in next || 'lastAt' in next)) void keep();
  };

  // Gespräch auf dem Gerät: ein Eintrag je Konto, damit ein Kontowechsel kein fremdes Gespräch zeigt
  let owner: string | null = null;
  const storageKey = (id: string) => `kater-gespraech:${id}`;
  async function keep(): Promise<void> {
    if (!owner) return;
    const { lines, lastAt } = state;
    await (lines.length
      ? AsyncStorage.setItem(storageKey(owner), JSON.stringify({ lines, lastAt }))
      : AsyncStorage.removeItem(storageKey(owner))
    ).catch(() => undefined);
  }
  async function restore(id: string | null): Promise<void> {
    if (id === owner) return;
    owner = id;
    state = { ...state, lines: [], lastAt: 0, waiting: false, aktion: undefined };
    if (id) {
      const raw = await AsyncStorage.getItem(storageKey(id)).catch(() => null);
      try {
        const saved = raw ? (JSON.parse(raw) as { lines?: KaterLine[]; lastAt?: number }) : null;
        const fresh = saved?.lastAt && Date.now() - saved.lastAt <= TALK_KEEP_MS;
        if (id === owner && fresh && Array.isArray(saved.lines)) state = { ...state, lines: saved.lines, lastAt: saved.lastAt! };
        else if (!fresh) await AsyncStorage.removeItem(storageKey(id)).catch(() => undefined);
      } catch {
        // Kaputter Eintrag: neu anfangen
      }
    }
    listeners.forEach((l) => l());
    if (state.lines.some((l) => l.ungelesen)) void deliver(state.lines);
  }
  if (modus === 'gespraech') {
    void supabase.auth.getSession().then(({ data }) => restore(data.session?.user.id ?? null));
    supabase.auth.onAuthStateChange((_event, next) => {
      // Supabase empfiehlt, im Rückruf nichts abzuwarten
      setTimeout(() => void restore(next?.user.id ?? null), 0);
    });
  }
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

  let retry: ReturnType<typeof setTimeout> | undefined;
  /** Ungelesenes noch einmal schicken, solange er offline ist */
  const planRetry = () => {
    if (retry) clearTimeout(retry);
    retry = setTimeout(() => {
      retry = undefined;
      if (current().lines.some((l) => l.ungelesen)) void deliver(current().lines);
    }, RETRY_MS);
  };

  // Ist er wieder da (Antwort im anderen Modus oder `kater_online()`), geht Ungelesenes sofort an ihn
  subscribeOffline(() => {
    if (!offline && current().lines.some((l) => l.ungelesen)) void deliver(current().lines);
  });

  /** Nachricht an den Kater; seine Antwort oder eine Meldung landet im Verlauf */
  async function send(text: string): Promise<void> {
    const message = text.trim();
    if (!message || current().waiting) return;
    await deliver([...current().lines, { von: 'ich', text: message }]);
  }

  /** Verlauf an die Function; endet er mit ungelesenen Nachrichten, antwortet der Kater auf alle zusammen */
  async function deliver(sent: KaterLine[]): Promise<void> {
    if (state.waiting) return;
    const lines = sent.map(({ von, text }) => ({ von, text }));
    // Offline wartet er still: kein „…“, die neue Nachricht steht gleich als ungelesen da
    const quiet = offline;
    const retrying = sent.some((l) => l.ungelesen);
    set({ lines: quiet ? markUnread(lines) : sent, waiting: !quiet, lastAt: Date.now() });
    let body: Answer | null = null;
    let noNet = false;
    try {
      const { data, error } = await supabase.functions.invoke<Answer>('kater', { body: { verlauf: lines, modus } });
      // Bei 4xx und 5xx steckt die Antwort im Fehler (FunctionsHttpError.context)
      body = data ?? ((await (error as { context?: Response } | null)?.context?.json?.().catch(() => null)) as Answer | null);
      noNet = !body && !!error && (error as { name?: string }).name === 'FunctionsFetchError';
    } catch {
      noNet = true;
    }
    if (body?.antwort) {
      setOffline(false);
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
    // Aufrufgrenze der Function (2026-12-28): sagen, wann es weitergeht, statt still zu warten oder ein Nickerchen
    const halt = grenzeAus(body);
    if (halt) {
      const text = grenzeText(halt, { selbst: t('Du schreibst mir gerade sehr schnell.'), wieder: (n) => t('Du kannst mir {n, plural, one {in einer Minute} other {in # Minuten}} wieder schreiben.', { n }) });
      set({ lines: [...lines, { von: 'kater', text }], waiting: false, aktion: 'brille', take: state.take + 1 });
      return;
    }
    // Offline, oder ein späterer Versuch scheitert anders: Die Nachrichten bleiben ungelesen, die App versucht es wieder
    if (body?.grund === 'guthaben' || (retrying && body?.grund !== 'grenze')) {
      if (body?.grund === 'guthaben') setOffline(true);
      set({ lines: markUnread(lines), waiting: false });
      planRetry();
      return;
    }
    const reason =
      body?.grund === 'grenze'
        ? t('Für heute hast Du mir genug geschrieben. Morgen bin ich wieder für Dich da.')
        : noNet
          ? t('Ich erreiche gerade kein Netz. Schreib mir wieder, wenn Du online bist.')
          : modus === 'helfer'
            ? t('Da ist bei uns etwas schiefgegangen, ich komme gerade nicht an Deine Aufgaben.')
            : t('Da ist bei uns etwas schiefgegangen, das liegt nicht an Dir. Ich mach kurz ein Nickerchen.');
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
  // Ungelesenes steht im Verlauf, es gibt noch keine Antwort in der Blase
  if (lines[lines.length - 1]?.ungelesen) return lines;
  for (let i = lines.length - 1; i >= 0; i--) if (lines[i].von === 'ich') return lines.slice(0, i);
  return [];
}
