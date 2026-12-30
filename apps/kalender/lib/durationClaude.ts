import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { outgoing, piecesOf, type Labels } from '@kiezcoins/daten/data/messagePrivacy';
import { supabase } from '@kiezcoins/daten/lib/supabase';
import { t } from '@kiezcoins/sprache/texts';

/**
 * Dauer mit Claude schätzen (Maria Arkadieff, 2026-12-30: „Ja“). Aus, bis die Person den Schalter unter „Passende
 * Zeiten“ einschaltet; der Schalter gilt auf diesem Gerät. Ist er aus, geht nichts weg: Das Formular bekommt dann gar
 * keine Schätzfunktion (`useDurationEstimate` gibt `undefined`).
 */
const KEY = 'kalender.dauer.claude';

/** Auf `false` lassen, bis die Function `dauer` ausgerollt ist: Ein Schalter ohne Wirkung steht nicht in der App */
export const DURATION_CLAUDE_READY = false;

export async function loadDurationClaude(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEY).catch(() => null)) === 'ja';
}

export async function saveDurationClaude(on: boolean): Promise<boolean> {
  try {
    if (on) await AsyncStorage.setItem(KEY, 'ja');
    else await AsyncStorage.removeItem(KEY);
    listeners.forEach((l) => l(on));
    return true;
  } catch {
    return false;
  }
}

const listeners = new Set<(on: boolean) => void>();

/**
 * Titel ohne Telefonnummern, Mail-Adressen, Links und Namen nach einer Anrede, wie vor „Mit Claude probieren“
 * (messagePrivacy). Andere Namen und Gesundheitsangaben erkennt die Regel nicht sicher; das sagt der Datenschutz.
 */
export function titleToSend(title: string): string {
  const labels: Labels = { person: t('Person'), phone: t('Telefon'), mail: t('Mail'), link: t('Link'), word: t('Wort') };
  return outgoing(piecesOf(title.trim()), labels).text;
}

/** Fragt die Function `dauer`. `null` bei Störung, Notaus, Grenze oder wenn Claude unsicher ist: Das Formular bleibt leer */
export async function estimateDuration(title: string): Promise<number | null> {
  const titel = titleToSend(title);
  if (titel.length < 3) return null;
  const { data, error } = await supabase.functions.invoke('dauer', { body: { titel } });
  if (error) return null;
  const m = (data as { minuten?: unknown } | null)?.minuten;
  return typeof m === 'number' ? m : null;
}

/** Für das Formular: die Schätzfunktion, nur wenn der Schalter an ist */
export function useDurationEstimate(): ((title: string) => Promise<number | null>) | undefined {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!DURATION_CLAUDE_READY) return;
    loadDurationClaude().then(setOn);
    listeners.add(setOn);
    return () => {
      listeners.delete(setOn);
    };
  }, []);
  return DURATION_CLAUDE_READY && on ? estimateDuration : undefined;
}
