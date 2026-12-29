import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { eventDate, type CalendarEvent } from '@kiezcoins/daten/data/calendar';
import { localDate } from '@kiezcoins/daten/data/reminders';
import { supabase } from '../lib/supabase';

/**
 * Importierte Termine einzeln ausblenden (Daria, 2026-11-14): Tippen auf die Karte › „Ausblenden“ oder nach links
 * ziehen. Der Termin verschwindet aus Routine und aus dem Kalender oben, im eigenen Kalender bleibt er. Je Termin mit
 * seinem Tag; vergangene Einträge räumt das Laden weg. Unter Funktionen › Kalender holt „Ausgeblendete Termine wieder
 * zeigen“ alle zurück.
 *
 * Seit 2026-12-28 stehen sie im Konto (`routine_hidden_events`, Migration 20261229000200), damit KiezCoins und der
 * Kalender auf allen Geräten dasselbe zeigen. Das Gerät hält eine Kopie für den Start ohne Netz (`KEY`, liest auch jede
 * ältere Version) und merkt sich, was noch nicht im Konto steht (`PENDING_KEY`). Fehlt die Tabelle, bleibt alles wie
 * bisher auf dem Gerät.
 */
const KEY = 'routine-ausgeblendet';
const PENDING_KEY = 'routine-ausgeblendet-offen';
const TABLE = 'routine_hidden_events';
const EMPTY = new Set<string>();

let hidden: Record<string, string> = {};
let ids: Set<string> = EMPTY;
const listeners = new Set<() => void>();

function publish(next: Record<string, string>) {
  hidden = next;
  ids = new Set(Object.keys(next));
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
}

const upcoming = (all: Record<string, string>) => {
  const today = localDate();
  return Object.fromEntries(Object.entries(all).filter(([, day]) => day >= today));
};

async function readJson(key: string): Promise<Record<string, string> | null> {
  try {
    const v = await AsyncStorage.getItem(key);
    return v ? (JSON.parse(v) as Record<string, string>) : null;
  } catch {
    return null;
  }
}

/** Noch nicht im Konto. Vor der ersten Abstimmung gilt alles auf dem Gerät als offen (ausgeblendet vor 2026-12-28). */
async function loadPending(): Promise<Record<string, string>> {
  return upcoming((await readJson(PENDING_KEY)) ?? (await readJson(KEY)) ?? {});
}
const savePending = (next: Record<string, string>) => AsyncStorage.setItem(PENDING_KEY, JSON.stringify(next)).catch(() => {});

const noTable = (e: { code?: string } | null) => e?.code === '42P01' || e?.code === 'PGRST205';

/** Gleicht mit dem Konto ab: Offenes hochladen, dann gilt, was im Konto steht, plus was noch offen ist */
let syncing: Promise<void> | null = null;
function sync(): Promise<void> {
  syncing ??= (async () => {
    const { data: auth } = await supabase.auth.getSession();
    if (!auth.session) return;
    let pending = await loadPending();
    const rows = Object.entries(pending).map(([event_id, day]) => ({ event_id, day }));
    if (rows.length) {
      const { error } = await supabase.from(TABLE).upsert(rows, { onConflict: 'user_id,event_id' });
      if (noTable(error)) return;
      if (!error) {
        pending = {};
        savePending(pending);
      }
    }
    const today = localDate();
    const { data, error } = await supabase.from(TABLE).select('event_id, day').gte('day', today);
    if (error || !data) return;
    if (!rows.length) savePending({});
    const server = Object.fromEntries((data as { event_id: string; day: string }[]).map((r) => [r.event_id, r.day]));
    publish({ ...server, ...pending });
    // Vergangene Tage im Konto aufräumen
    supabase.from(TABLE).delete().lt('day', today).then(() => undefined, () => undefined);
  })().finally(() => {
    syncing = null;
  });
  return syncing;
}

readJson(KEY).then((v) => {
  if (v) publish({ ...upcoming(v), ...hidden });
});
supabase.auth.onAuthStateChange((event) => {
  // Erst nach dem Rückruf abfragen: Supabase hält während des Rückrufs eine Sperre auf der Sitzung
  if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') setTimeout(() => void sync(), 0);
});

export function hideEvent(e: CalendarEvent) {
  const day = eventDate(e);
  publish({ ...hidden, [e.id]: day });
  supabase
    .from(TABLE)
    .upsert({ event_id: e.id, day }, { onConflict: 'user_id,event_id' })
    .then(
      async ({ error }) => {
        if (error && !noTable(error)) savePending({ ...(await loadPending()), [e.id]: day });
      },
      async () => savePending({ ...(await loadPending()), [e.id]: day }),
    );
}

export function showHiddenEvents() {
  publish({});
  savePending({});
  supabase.from(TABLE).delete().gte('day', '0001-01-01').then(() => undefined, () => undefined);
}

/** ids der ausgeblendeten Termine */
export function useHiddenEvents(): Set<string> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => ids,
    () => ids,
  );
}
