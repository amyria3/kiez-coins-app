import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, View } from 'react-native';
import { whenUntouched } from '../../lib/touching';

import { type ShowcaseEvent } from '../../data/showcase';
import { appLook } from '@kiezcoins/ui/theme/look';

/**
 * Routine im Kiez-Look (Daria, 2026-11-12), nach der Vorlage „ListEasy“: oben der Kalender, darunter drei Gruppen
 * mit farbigen Karten, jede Gruppe waagerecht scrollbar, die Seite senkrecht.
 * Lila und das Grün des Systems bleiben der Bedienung vorbehalten, die Karten haben eigene Farben.
 * Der Kater rechts oben zeigt den Stand; später als kurzes Video (wartet, freut sich, sauer …).
 * Entwürfe: Projektordner routine-karte/2026-11-12_*.png
 */


export type Saved = ShowcaseEvent & { showcase: string; showcaseId: string };

export const noLock = () => {};

/**
 * Datum von heute, das um Mitternacht weiterspringt: auch wenn die Seite offen bleibt und auch nach dem Aufwachen des
 * Geräts, wo ein Zeitgeber über Mitternacht hinweg ausfallen kann (Daria, 2026-12-01, Bilder von 23:57 bis 0:00)
 */
export function useToday(): Date {
  const [now, setNow] = useState(() => new Date());
  const day = now.toDateString();
  useEffect(() => {
    const check = () => setNow((prev) => (new Date().toDateString() === prev.toDateString() ? prev : new Date()));
    const next = new Date(now);
    next.setHours(24, 0, 1, 0);
    const id = setTimeout(check, next.getTime() - Date.now());
    const app = AppState.addEventListener('change', (s) => s === 'active' && check());
    const onVisible = () => typeof document !== 'undefined' && document.visibilityState === 'visible' && check();
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(id);
      app.remove();
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);
  return now;
}

/** Uhrzeit für Dringlichkeit und Sortierung; jede Minute neu */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    // Neu sortieren erst, wenn kein Finger liegt: sonst wandert eine Karte unter dem Finger weg (Daria, 2026-11-14)
    let cancel = () => {};
    const id = setInterval(() => {
      cancel();
      cancel = whenUntouched(() => setNow(new Date()));
    }, 60_000);
    return () => {
      clearInterval(id);
      cancel();
    };
  }, []);
  return now;
}

/**
 * „Später“ (Daria, 2026-11-13): Karte nach oben ziehen schiebt sie für eine Stunde ans Ende ihrer Gruppe, und sie
 * wackelt so lange nicht. Gilt nur auf diesem Gerät.
 */
const LATER_KEY = 'routine-spaeter';
const LATER_MS = 60 * 60 * 1000;
export function useLater() {
  const [later, setLater] = useState<Record<string, number>>({});
  useEffect(() => {
    AsyncStorage.getItem(LATER_KEY).then(
      (v) => v && setLater(JSON.parse(v) as Record<string, number>),
      () => {},
    );
  }, []);
  const snooze = useCallback(
    (id: string) =>
      setLater((all) => {
        const next = Object.fromEntries(Object.entries(all).filter(([, until]) => until > Date.now()));
        next[id] = Date.now() + LATER_MS;
        AsyncStorage.setItem(LATER_KEY, JSON.stringify(next)).catch(() => {});
        return next;
      }),
    [],
  );
  return { later, snooze };
}

/** Solange eine Karte angehoben ist, scrollen weder die Reihe noch die Seite */
export const DragLock = createContext<(on: boolean) => void>(() => {});
/** Bewegte Karten an (Dein Konto › Funktionen): Schräge, Wackeln, Halten und Ziehen (Daria, 2026-11-13) */
export const Motion = createContext(true);
/** Karte liegt im Stapel nicht oben: Inhalt in zurückgenommener Tinte (emphasis.humble, Daria, 2026-11-28) */
export const CardHumble = createContext(false);
/**
 * Sichtbarkeit des Inhalts einer Karte im Stapel, 0 bis 1 (Daria, 2026-11-30: „Hier again ein Alignment Problem“):
 * Zugeklappt sind die hinteren Karten leere Blätter, so hoch wie die vordere. Erst beim Auffächern erscheint ihr Inhalt.
 */
export const CardVeil = createContext<{ veil: Animated.Value; clip: Animated.Value } | null>(null);
/**
 * Stapel aufgefächert: Dann bekommt jede Karte die Mindesthöhe, nicht nur die vordere (Maria, 2026-12-28, zu Yoga
 * neben „Müll rausbringen“: „Gib allen dieselbe Mindesthöhe“). Zugeklappt bleiben die hinteren so hoch wie ihr Inhalt.
 */
export const StackOpen = createContext(false);
export const PageLock = createContext<(on: boolean) => void>(() => {});

/** Leichte, unregelmäßige Schräge je Karte (Daria, 2026-11-13); fest an der id, damit nichts springt */
const TILTS = [-1.4, 0.9, -0.5, 1.6, -1.1, 0.4, 1.2, -0.8];
export function tiltOf(key: string): number {
  // Mono: Karten liegen gerade (Daria, 2026-11-25: „ohne handgezeichnete Elemente“)
  if (!appLook.handDrawn) return 0;
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) | 0;
  return TILTS[Math.abs(h) % TILTS.length];
}

/** Leichter, fester Versatz nach links oder rechts je Karte im Stapel (Daria, 2026-11-28: „links und rechts verschieben“) */
const SHIFTS = [-5, 4, -2, 6, -4, 2, 5, -6];
export function shiftOf(key: string): number {
  if (!appLook.handDrawn) return 0;
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) | 0;
  return SHIFTS[(Math.abs(h) >> 3) % SHIFTS.length];
}

/** Karte im Stapel meldet die Höhe von Zeit und Titel (Daria, 2026-11-28) */
/**
 * Seite bis zu einem Stapel scrollen, z. B. nach Tippen auf einen Termin in der kurzen Liste (Daria, 2026-11-28).
 * `bottom`: nur so weit nach unten, dass das Ende des Elements über der Leiste zu sehen ist (Auffächern, Daria, 2026-11-28).
 */
export const ScrollToView = createContext<((view: View, align?: 'top' | 'bottom') => void) | null>(null);

export const StackHead = createContext<((height: number) => void) | null>(null);

/** Wer in den Systemeinstellungen weniger Bewegung wählt, bekommt kein Wackeln */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce, () => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

/** Überschrift mit Anzahl, darunter die Karten nebeneinander zum Wischen */
