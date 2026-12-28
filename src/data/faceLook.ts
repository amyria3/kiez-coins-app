import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { supabase } from '@kiezcoins/daten/lib/supabase';
import { useFaceShown } from './features';
import { useFeature } from './unlock';

/**
 * „Gesicht zeigen“ (Maria Arkadieff, 2026-12-22): ob die Kamera in der Eingabe an den Kater erscheint und ob die
 * Erklärung schon gelesen werden konnte. Sie erscheint, wenn die Funktion freigeschaltet ist (`gesicht`,
 * public.features), die Person sie unter Dein Konto › Funktionen oder im Onboarding eingeschaltet hat (Einwilligung)
 * und kein Notaus gesetzt ist (public.notaus, Zeile `gesicht`). Der Notaus wirkt hier in der App, weil die Erkennung
 * auf dem Gerät läuft; den Ausdruck nimmt die Function `kater` wie jede Nachricht an, ihr Notaus ist `kater_ki`.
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

/** Die Erklärung „Was passiert mit meinem Gesicht?“ steht im Onboarding, bis die Kamera einmal lief (auf dem Gerät) */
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
