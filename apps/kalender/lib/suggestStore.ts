import AsyncStorage from '@react-native-async-storage/async-storage';

import { localDate } from '@kiezcoins/daten/data/reminderDates';

/**
 * Was der Kalender für passende Zeiten (Blatt I) auf diesem Gerät merkt: was heute eingeschoben oder abgelehnt ist, und
 * ab wann Haken zählen („Gelerntes löschen“). Heutiges verfällt am nächsten Tag von selbst. Die Schalter „Passende
 * Zeiten vorschlagen“ und „keine Vorschläge“ je Eintrag liegen im Konto (`suggest_times`, `reminders.suggest`).
 */
export type SuggestStore = {
  /** Tag, für den `placed` und `notToday` gelten */
  day: string;
  /** Heute eingeschoben: Zeilenschlüssel → „HH:MM“ */
  placed: Record<string, string>;
  /** Heute nicht: Zeilenschlüssel */
  notToday: string[];
  /** Haken zählen erst ab diesem Tag */
  learnedFrom?: string;
};

const KEY = 'kalender-passende-zeiten-v1';
const EMPTY = (): SuggestStore => ({ day: localDate(), placed: {}, notToday: [] });

export async function loadSuggestStore(): Promise<SuggestStore> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const v = raw ? ({ ...EMPTY(), ...JSON.parse(raw) } as SuggestStore) : EMPTY();
    // Eingeschoben und „Heute nicht“ gelten nur für einen Tag
    return v.day === localDate() ? v : { ...v, day: localDate(), placed: {}, notToday: [] };
  } catch {
    return EMPTY();
  }
}

/** Ändert den Speicher und gibt den neuen Stand zurück; `null`, wenn das Gerät nicht speichern konnte */
export async function changeSuggestStore(change: (s: SuggestStore) => SuggestStore): Promise<SuggestStore | null> {
  const next = change(await loadSuggestStore());
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
}
