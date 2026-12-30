import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { DEFAULT_DAY_TIMES, type DayTimes, type Plan } from './plans';
import { readSharedDayTimes } from './shield';

/**
 * Sperrzeiten liegen nur auf dem Gerät (kein Konto, Maria Arkadieff, 2026-12-28). Die gewählten Apps selbst kennt nur
 * Apple: Detox hält davon nur eine Kennung je Sperrzeit (lib/shield.ios.ts).
 */
const KEY = 'detox-plaene';
const WARN_KEY = 'detox-vorwarnung';

export async function loadPlans(): Promise<Plan[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Plan[]) : [];
  } catch {
    return [];
  }
}

export async function savePlans(plans: Plan[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(plans));
}

/** Vorwarnung 5 Minuten vor jeder Sperre (Kater-Hilfe, Maria, 2026-12-29). Ohne eigene Wahl an. */
export async function loadWarning(): Promise<boolean> {
  return (await AsyncStorage.getItem(WARN_KEY)) !== 'aus';
}
export async function saveWarning(on: boolean) {
  await AsyncStorage.setItem(WARN_KEY, on ? 'an' : 'aus');
}

/** Tagesbeginn und Feierabend: aus „Dein Tag“ im Kalender, über die gemeinsame App-Gruppe. Sonst 8:00 und 21:00 wie im Kalender. */
export function loadDayTimes(): DayTimes {
  return readSharedDayTimes() ?? DEFAULT_DAY_TIMES;
}

/** Kommen Tagesbeginn und Feierabend schon aus dem Kalender? */
export const dayTimesFromCalendar = () => readSharedDayTimes() !== null;

/** Sperrzeiten samt Speichern, für die Seiten */
export function usePlans() {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  useEffect(() => {
    loadPlans().then(setPlans);
  }, []);
  const save = useCallback(async (next: Plan[]) => {
    setPlans(next);
    await savePlans(next);
  }, []);
  return { plans, save, reload: () => loadPlans().then(setPlans) };
}

/** Offene Bitte an die Vertrauensperson, damit die Freigabe auch ankommt, wenn die Seite „Notfall“ zu ist */
const PENDING = 'detox-bitte';
export type Pending = { request: string; plan: string };
export const loadPending = async (): Promise<Pending | null> => JSON.parse((await AsyncStorage.getItem(PENDING)) ?? 'null');
export const savePending = (p: Pending | null) => (p ? AsyncStorage.setItem(PENDING, JSON.stringify(p)) : AsyncStorage.removeItem(PENDING));
