import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Ausgeschaltete Kalender (Blatt F „Deine Kalender“), auf dem Gerät gemerkt. Seitenleiste am Desktop und die Seite
 * „Deine Kalender“ teilen denselben Stand.
 */
const KEY = 'kalender.ausgeschaltet';
let hidden: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
let loaded = false;

function publish(next: Set<string>) {
  hidden = next;
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, JSON.stringify([...next])).catch(() => {});
}

function load() {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(KEY)
    .then((v) => {
      if (!v) return;
      hidden = new Set(JSON.parse(v) as string[]);
      listeners.forEach((l) => l());
    })
    .catch(() => {});
}

const subscribe = (l: () => void) => {
  load();
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Ausgeschaltete eigene Quellen (`termine`, `aufgaben`, `gemerkt`) */
export function useHiddenCalendars(): ReadonlySet<string> {
  return useSyncExternalStore(
    subscribe,
    () => hidden,
    () => hidden,
  );
}

export function setCalendarShown(source: string, shown: boolean) {
  const next = new Set(hidden);
  if (shown) next.delete(source);
  else next.add(source);
  publish(next);
}
