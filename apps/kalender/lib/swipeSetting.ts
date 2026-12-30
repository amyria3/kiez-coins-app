import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Wischen an Einträgen ein oder aus (Maria, 2026-12-30: „Wischen möchte ich in den Settings abstellen können, in diesem
 * Fall sollte ein Menü auftauchen (wie vorher)“). Ab Werk an, auf dem Gerät gemerkt wie „Deine Kalender“. Aus: Tag und
 * Stapel wischen nicht, Halten öffnet das Menü der Zeile mit denselben Handlungen.
 */
const KEY = 'kalender.wischen';
let on = true;
let loaded = false;
const listeners = new Set<() => void>();

const subscribe = (l: () => void) => {
  if (!loaded) {
    loaded = true;
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v !== 'aus') return;
        on = false;
        listeners.forEach((f) => f());
      })
      .catch(() => {});
  }
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useSwipeOn(): boolean {
  return useSyncExternalStore(subscribe, () => on, () => on);
}

export function setSwipeOn(next: boolean) {
  on = next;
  listeners.forEach((f) => f());
  AsyncStorage.setItem(KEY, next ? 'an' : 'aus').catch(() => {});
}
