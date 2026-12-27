import AsyncStorage from '@react-native-async-storage/async-storage';
import { AccessibilityInfo } from 'react-native';

import { localDay, startFilmDue } from '../data/startFilmDay';

/** Tag, an dem der Startfilm zuletzt lief (src/data/startFilmDay.ts) */
const START_FILM_DAY_KEY = 'start_film_day_v1';

/**
 * Läuft heute der Startfilm (components/StartFilm.tsx)? Nein, wenn er heute schon lief, und nein bei „Bewegung
 * reduzieren“: Dann steht der bisherige Startbildschirm still da. Fehlt der Speicher, kein Film.
 */
export async function loadStartFilmDue(): Promise<boolean> {
  try {
    const [last, still] = await Promise.all([
      AsyncStorage.getItem(START_FILM_DAY_KEY),
      AccessibilityInfo.isReduceMotionEnabled().catch(() => false),
    ]);
    return !still && startFilmDue(last, new Date());
  } catch {
    return false;
  }
}

/** Sobald das erste Bild zu sehen ist: Heute zählt der Film als gezeigt, auch wenn jemand ihn überspringt. */
export function markStartFilmShown() {
  AsyncStorage.setItem(START_FILM_DAY_KEY, localDay(new Date())).catch(() => undefined);
}

/**
 * Wer nicht angemeldet ist, sieht den Startfilm auf der Begrüßung statt als eigenen Bildschirm (Maria Arkadieff,
 * 2026-12-28, Karte „Film wird die Begrüßung“). src/app/_layout.tsx gibt ihn dorthin weiter, die Begrüßung nimmt ihn
 * genau einmal; danach zeigt sie das letzte Bild still.
 */
let welcomeFilm = false;
export function handStartFilmToWelcome() {
  welcomeFilm = true;
}
export function takeWelcomeFilm(): boolean {
  const due = welcomeFilm;
  welcomeFilm = false;
  return due;
}
