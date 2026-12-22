import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { supabase } from '../lib/supabase';
import { useFaceShown } from './features';
import { useFeature } from './unlock';

/**
 * Stimmungsknopf „Schau mich an“ (Maria Arkadieff, 2026-12-22): ob er erscheint und ob die Erklärung schon gelesen
 * werden konnte. Er erscheint, wenn die Funktion freigeschaltet ist (`gesicht`, public.features), die Person ihn nicht
 * unter Dein Konto › Funktionen ausgeschaltet hat und kein Notaus gesetzt ist (public.notaus, Zeile `gesicht`).
 * Der Notaus wirkt hier in der App, weil die Erkennung auf dem Gerät läuft und keine Anfrage an den Server stellt.
 */
let notausCache: boolean | undefined;
let notausRequest: Promise<boolean> | null = null;
function loadNotaus(): Promise<boolean> {
  if (notausCache !== undefined) return Promise.resolve(notausCache);
  notausRequest ??= Promise.resolve(supabase.rpc('notaus_aus', { p_key: 'gesicht' }))
    .then(({ data }) => (notausCache = data === true))
    // Störung beim Nachsehen: Knopf bleibt, wie beim KI-Kater
    .catch(() => false);
  return notausRequest;
}

export function useFaceLookAvailable(): boolean {
  const unlocked = useFeature('gesicht');
  const shown = useFaceShown();
  const [off, setOff] = useState(notausCache ?? false);
  useEffect(() => {
    let live = true;
    loadNotaus().then((v) => live && setOff(v));
    return () => {
      live = false;
    };
  }, []);
  return unlocked && shown && !off;
}

/** Die Erklärung „Was passiert mit dem Bild?“ steht unter dem Knopf, bis er einmal benutzt wurde (auf dem Gerät) */
const USED_KEY = 'gesicht-benutzt';
let usedCache: boolean | undefined;
export function useFaceLookUsed(): [boolean | undefined, () => void] {
  const [used, setUsed] = useState(usedCache);
  useEffect(() => {
    if (usedCache !== undefined) return;
    AsyncStorage.getItem(USED_KEY)
      .then((v) => setUsed((usedCache = v === '1')))
      .catch(() => setUsed((usedCache = false)));
  }, []);
  const markUsed = () => {
    usedCache = true;
    setUsed(true);
    AsyncStorage.setItem(USED_KEY, '1').catch(() => {});
  };
  return [used, markUsed];
}

/**
 * Läuft gerade die Kamera? Solange bleibt die Stufe „Kater“ über dem Tag offen (`useQuietAfter` in calendar.tsx),
 * danach beginnt ihre Ruhezeit neu, damit der Satz des Katers zu lesen ist.
 */
let looking = false;
const lookListeners = new Set<() => void>();
export function setFaceLooking(on: boolean) {
  if (looking === on) return;
  looking = on;
  lookListeners.forEach((l) => l());
}
const subscribeLooking = (l: () => void) => {
  lookListeners.add(l);
  return () => {
    lookListeners.delete(l);
  };
};
export const useFaceLooking = () => useSyncExternalStore(subscribeLooking, () => looking, () => looking);
