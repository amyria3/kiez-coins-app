import { useSyncExternalStore } from 'react';
import type { GroupEntry } from '@kiezcoins/daten/data/groupEntryDates';

import type { CalendarEvent } from '@kiezcoins/daten/data/calendar';
import type { Reminder } from '@kiezcoins/daten/data/reminders';
import type { ShowcaseEvent } from './showcase';

/**
 * Was die Routine gerade zeigt, für den Kalender im Feed-Kopf (Daria, 2026-11-14): Der Kalender liegt hinter den
 * Umschaltern und kommt beim Aufziehen hervor. Die Liste lädt `RoutineContent` und meldet sie hier.
 */
export type RoutineData = {
  list: Reminder[];
  events: CalendarEvent[];
  saved: (ShowcaseEvent & { showcase: string; showcaseId: string })[];
  /** Gemeinsame Kalender (Maria, 2026-12-28), ohne die, bei denen ich „Kann nicht“ gesagt habe */
  group?: GroupEntry[];
};

let current: RoutineData | null = null;
const listeners = new Set<() => void>();

export function publishRoutineData(data: RoutineData | null) {
  current = data;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export function useRoutineData(): RoutineData | null {
  return useSyncExternalStore(subscribe, () => current, () => current);
}

/** Kalender im Feed-Kopf offen: Dann tritt der Kater in der Liste zur Seite (Daria, 2026-11-14) */
let calendarShown = false;
const calendarListeners = new Set<() => void>();
const subscribeCalendar = (l: () => void) => {
  calendarListeners.add(l);
  return () => {
    calendarListeners.delete(l);
  };
};
export function useCalendarShown(): boolean {
  return useSyncExternalStore(subscribeCalendar, () => calendarShown, () => calendarShown);
}

/**
 * Kalender als Teil der Seite in Stufen (Daria, 2026-11-28: „Statt Overlay ist der Kalender ein Teil des Screens“):
 * 0 zu, 1 nur der Kater mit seinem Gruß, 2 die Woche, 3 kurze Liste mit Terminen, 4 ganzer Monat. Dazwischen und den
 * Karten liegt eine Pille zum Schieben. Die Liste kommt nach der Woche (Daria, 2026-11-28: „Diese Ansicht NACH der
 * Ansicht mit den Wochen-Kreisen“), der Kater vor dem Kalender („first see good morning, THEN the stage 1 of the
 * overview calendar“).
 */
export type CalendarLevel = 0 | 1 | 2 | 3 | 4;
export const CALENDAR_TOP: CalendarLevel = 4;
let calendarLevel: CalendarLevel = 1;
const levelListeners = new Set<() => void>();
/**
 * Stufe 2 (Woche) ist ausgeblendet (Maria, 2026-12-21: „diese Ansicht (1 Woche) ausblenden“): Wer dorthin will, landet
 * in Richtung der Bewegung auf der nächsten Stufe, also Kater → kurze Liste und zurück kurze Liste → Kater.
 */
const HIDDEN_LEVEL = 2;
export function setCalendarLevel(level: number) {
  let next = Math.max(0, Math.min(CALENDAR_TOP, Math.round(level))) as CalendarLevel;
  if (next === HIDDEN_LEVEL) next = (next > calendarLevel ? HIDDEN_LEVEL + 1 : HIDDEN_LEVEL - 1) as CalendarLevel;
  if (calendarLevel === next) return;
  calendarLevel = next;
  levelListeners.forEach((l) => l());
}
export const getCalendarLevel = () => calendarLevel;
/** Die Stufen, die es zu sehen gibt, in ihrer Reihenfolge */
const SHOWN_LEVELS = ([0, 1, 2, 3, 4] as const).filter((l) => l !== HIDDEN_LEVEL);
/**
 * Stufe `steps` Schritte weiter als `from`, über die sichtbaren Stufen gezählt. Für das Ziehen an der Pille: Das Ziel
 * hängt nur am Startpunkt und am Weg des Fingers. Mit `setCalendarLevel(from + steps)` landete der Finger im Bereich der
 * ausgeblendeten Woche, und jede Bewegung dort sprang zwischen Kater und kurzer Liste hin und her, viele Male in der
 * Sekunde. Auf dem iPhone stürzte die App dabei ab (Maria, 2026-12-21).
 */
export function calendarLevelBy(from: CalendarLevel, steps: number): CalendarLevel {
  const at = SHOWN_LEVELS.findIndex((l) => l >= from);
  const index = Math.max(0, Math.min(SHOWN_LEVELS.length - 1, (at < 0 ? SHOWN_LEVELS.length - 1 : at) + steps));
  return SHOWN_LEVELS[index];
}
const subscribeLevel = (l: () => void) => {
  levelListeners.add(l);
  return () => {
    levelListeners.delete(l);
  };
};
export function useCalendarLevel(): CalendarLevel {
  return useSyncExternalStore(subscribeLevel, () => calendarLevel, () => calendarLevel);
}

/** Ganzer Monat statt einer Woche (Daria, 2026-11-14), heute die oberste Stufe des Kalenders */
export function setCalendarMonth(on: boolean) {
  setCalendarLevel(on ? CALENDAR_TOP : Math.min(calendarLevel, 2));
}
export function useCalendarMonth(): boolean {
  return useCalendarLevel() === CALENDAR_TOP;
}

/** Gewählter Tag: Kalender und Tagesstapel zeigen denselben (Daria, 2026-11-28: „Click auf den Tag öffnet den Tag“) */
let routineDay: string | null = null;
const dayListeners = new Set<() => void>();
export function setRoutineDay(day: string | null) {
  if (routineDay === day) return;
  routineDay = day;
  dayListeners.forEach((l) => l());
}
const subscribeDay = (l: () => void) => {
  dayListeners.add(l);
  return () => {
    dayListeners.delete(l);
  };
};
export function useRoutineDay(): string | null {
  return useSyncExternalStore(subscribeDay, () => routineDay, () => routineDay);
}

/**
 * Karte, zu der die Seite springen soll (Daria, 2026-11-28: „Tap auf einen Termin sollte zur Karte scrollen und die
 * Karte wählen“). Der Stapel des Tages holt sie nach vorn und meldet sie danach als erledigt.
 */
let focusCard: string | null = null;
const focusListeners = new Set<() => void>();
export function setFocusCard(key: string | null) {
  if (focusCard === key) return;
  focusCard = key;
  focusListeners.forEach((l) => l());
}
const subscribeFocus = (l: () => void) => {
  focusListeners.add(l);
  return () => {
    focusListeners.delete(l);
  };
};
export function useFocusCard(): string | null {
  return useSyncExternalStore(subscribeFocus, () => focusCard, () => focusCard);
}

/** Was der Kater über den gewählten Tag sagt: Die Liste rechnet es aus, die Stufen über dem Kalender zeigen es */
let katerLine = '';
const katerListeners = new Set<() => void>();
export function setKaterLine(line: string) {
  if (katerLine === line) return;
  katerLine = line;
  katerListeners.forEach((l) => l());
}
const subscribeKater = (l: () => void) => {
  katerListeners.add(l);
  return () => {
    katerListeners.delete(l);
  };
};
export function useKaterLine(): string {
  return useSyncExternalStore(subscribeKater, () => katerLine, () => katerLine);
}

/**
 * Ausgeklappte Karte (Daria, 2026-11-28: „Wenn ich die Karte ausklappe: Katze oben ausgeblendet, dafür Katze auf der
 * Karte und eine Aufdröselung des Fortschritts“). Höchstens eine zur Zeit; solange eine offen ist, schweigt der Kater
 * über dem Kalender.
 */
let expandedCard: string | null = null;
const expandedListeners = new Set<() => void>();
export function setExpandedCard(key: string | null) {
  if (expandedCard === key) return;
  expandedCard = key;
  expandedListeners.forEach((l) => l());
}
export const getExpandedCard = () => expandedCard;
const subscribeExpanded = (l: () => void) => {
  expandedListeners.add(l);
  return () => {
    expandedListeners.delete(l);
  };
};
export function useExpandedCard(): string | null {
  return useSyncExternalStore(subscribeExpanded, () => expandedCard, () => expandedCard);
}

/**
 * Desktop: Tag mit Stapeln oder Monat über die ganze Breite (Daria, 2026-11-29: „die raumeffiziente Ansicht“).
 * Umschalten mit „Tag | Monat“; ein Klick auf einen Tag im Monat öffnet seinen Tag.
 */
let desktopView: 'day' | 'month' = 'day';
const viewListeners = new Set<() => void>();
export function setRoutineDesktopView(view: 'day' | 'month') {
  if (desktopView === view) return;
  desktopView = view;
  viewListeners.forEach((l) => l());
}
const subscribeView = (l: () => void) => {
  viewListeners.add(l);
  return () => {
    viewListeners.delete(l);
  };
};
export function useRoutineDesktopView(): 'day' | 'month' {
  return useSyncExternalStore(subscribeView, () => desktopView, () => desktopView);
}

/**
 * Neue Erinnerung neben dem Tag (Daria, 2026-11-30: „wenn ich auf den Tag drücke, dann schiebt sich der Kater weg,
 * der kleine Kalender ebenfalls weg (nach unten) und von außen schiebt sich das Menü zum Erstellen, während im Zentrum
 * die Tagesansicht eingeblendet wird, und die Termine aufgefächert werden“). Desktop, rechte Spalte: der Tag, für den
 * das Formular offen ist, sonst `null`. Die Stapel dieses Tages fächern sich auf, solange es offen ist.
 */
let composeDay: string | null = null;
const composeListeners = new Set<() => void>();
export function setComposeDay(day: string | null) {
  if (composeDay === day) return;
  composeDay = day;
  composeListeners.forEach((l) => l());
}
const subscribeCompose = (l: () => void) => {
  composeListeners.add(l);
  return () => {
    composeListeners.delete(l);
  };
};
export function useComposeDay(): string | null {
  return useSyncExternalStore(subscribeCompose, () => composeDay, () => composeDay);
}

/** Gespeichert in der Spalte: Die Routine lädt neu, ohne dass die Seite den Fokus wechselt */
let routineVersion = 0;
const versionListeners = new Set<() => void>();
export function bumpRoutine() {
  routineVersion++;
  versionListeners.forEach((l) => l());
}
const subscribeVersion = (l: () => void) => {
  versionListeners.add(l);
  return () => {
    versionListeners.delete(l);
  };
};
export function useRoutineVersion(): number {
  return useSyncExternalStore(subscribeVersion, () => routineVersion, () => routineVersion);
}

/**
 * Höhe der Kopfzeile des Tages am Desktop (Datum, Pfeile, „Tag | Monat“). Der Kopf von „Neue Erinnerung“ in der
 * rechten Spalte nimmt dieselbe Höhe und mittet darin, damit Titel und „Monat“ auf einer Linie stehen (Daria,
 * 2026-11-30: „Raster beachten“).
 */
let dayHeadHeight = 0;
const headListeners = new Set<() => void>();
export function setDayHeadHeight(h: number) {
  if (dayHeadHeight === h) return;
  dayHeadHeight = h;
  headListeners.forEach((l) => l());
}
const subscribeHead = (l: () => void) => {
  headListeners.add(l);
  return () => {
    headListeners.delete(l);
  };
};
export function useDayHeadHeight(): number {
  return useSyncExternalStore(subscribeHead, () => dayHeadHeight, () => dayHeadHeight);
}
