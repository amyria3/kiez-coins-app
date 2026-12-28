import { useExtrasShown, useRoutineShown, useRoutineStandardSaved } from './features';
import { useFeature } from './unlock';
import { useAccount } from './account';

/**
 * Darf diese Person Routine (Erinnerungen) überhaupt haben? Feature `routine` (unlock.ts), nur mit echten Daten.
 * Für alle an (Daria, 2026-11-10).
 */
export function useRoutineAvailable(): boolean {
  const { mode } = useAccount();
  const on = useFeature('routine');
  return mode === 'live' && on;
}

/** Knopf „Routine“ im Feed und Kater-Hinweise: verfügbar und unter Funktionen nicht ausgeblendet (Daria, 2026-11-10) */
export function useRoutineEnabled(): boolean {
  const available = useRoutineAvailable();
  const shown = useRoutineShown();
  return available && shown;
}

/** Routine ist der Standard und die App öffnet sie beim Start (Dein Konto › Funktionen, Daria, 2026-11-10) */
export function useRoutineIsStandard(): boolean {
  const enabled = useRoutineEnabled();
  const saved = useRoutineStandardSaved();
  return enabled && saved;
}

/**
 * Kalender (Daria, 2026-11-10): gehört zu Routine und hat eine eigene Freischaltung (`kalender`). Verfügbar heißt: Die
 * Person darf ihn haben, er steht unter Dein Konto › Einstellungen.
 */
export function useCalendarAvailable(): boolean {
  const routine = useRoutineAvailable();
  const on = useFeature('kalender');
  return routine && on;
}

/**
 * Kalender eingeschaltet: verfügbar und in der Einführung nicht mit „Nein, danke“ abgelehnt (Daria, 01.12.2026).
 * Dafür gibt es unter Funktionen › Kalender wieder einen Schalter für den ganzen Kalender; darunter hat jeder
 * Kalender und der Export seinen eigenen (Daria, 2026-11-13).
 */
export function useCalendarOn(): boolean {
  const available = useCalendarAvailable();
  const shown = useExtrasShown().kalender;
  return available && shown;
}

/** Kalender an: eingeschaltet und Routine nicht ausgeblendet */
export function useCalendarEnabled(): boolean {
  const on = useCalendarOn();
  const routine = useRoutineShown();
  return on && routine;
}
