import { space } from '../../theme/tokens';

/**
 * Maße der Routine (aus RoutineList.tsx, 2026-11-15). Ohne Abhängigkeiten, damit styles.ts sie beim Laden schon hat.
 * Die Farben der Karten und des Kalenders lesen die Komponenten direkt aus `color.routine` (tokens.ts), damit sie einem
 * Wechsel des Looks folgen (2026-11-30).
 */
/** Kreis in der Legende unter dem Monat: so hoch wie die Großbuchstaben daneben (14 px Schrift) */
export const LEGEND_DAY = 10;
export const CARD_MIN = 260;
/**
 * Breiteste Karte in einer Reihe mit mehreren Karten (Daria, 2026-11-27: „Bei dieser Breite des Bildschirms müssen
 * die Karten nicht so krass breit sein“, danach „Karte muss weniger breit sein“): 300 ist knapp mehr, als Knöpfe,
 * „•••“ und Kater brauchen. Bis 376 pt Bildschirmbreite gilt weiter Spalte minus 36; breitere Spalten zeigen mehr von
 * der nächsten Karte, auf dem Tablet stehen mehrere Karten nebeneinander.
 */
export const CARD_MAX = 300;
export const GUTTER = space[20];
/**
 * Karten anheben und ziehen (Daria, 2026-11-13): Kurz halten hebt die Karte an wie einen Zettel. Dann nach rechts
 * ziehen erledigt, nach links abbrechen, nach oben später. Normales Wischen blättert weiter durch die Karten.
 * Vorher ging Wischen nur bei der einzigen Karte einer Gruppe, und langes Drücken brach ab.
 */
// Maria, 2026-12-21: „wischen einfacher machen“. Vorher 88 pt ziehen nach 350 ms Halten, jetzt 64 pt nach 250 ms.
export const DRAG_AT = 64;
/** Nach oben folgt die Karte nur zu diesem Teil dem Finger */
export const UP_FACTOR = 0.4;
/** Platz über der Reihe, in den die Karte beim Anheben und Hochziehen ragen darf, ohne abgeschnitten zu werden */
export const UP_ROOM = 52;
export const LIFT_MS = 250;

/**
 * Mindesthöhe einer Routine-Karte (Maria, 2026-12-21: „Größere Karten wären auf jeden Fall wichtig“, die Karten seien
 * „zu klein zum Wischen“). Vorher richtete sich die Höhe nach dem Inhalt, eine Karte mit Titel und Knöpfen war am Handy
 * rund 148 pt hoch.
 */
export const CARD_MIN_HEIGHT = 260;
/**
 * Zweite Runde (Maria, 2026-12-21, 12:06: „alle Karten müssen nochmal wachsen“): Die vordere Karte nimmt gut zwei Fünftel
 * der Fensterhöhe ein, mindestens `CARD_MIN_HEIGHT`, höchstens `CARD_MAX_HEIGHT`. Am iPhone (812–932 pt) sind das
 * 340–390 pt. Höher als 400 bliebe unter der Karte am Handy kein Platz mehr für „Deine Stapel“.
 */
/** Titel bis zu drei Zeilen, vorher zwei (Maria, 2026-12-21, Pin auf der großen Karte: „Hier passt wohl auch eine Zeile mehr rein“) */
export const TITLE_LINES = 3;
export const CARD_SCREEN_SHARE = 0.42;
export const CARD_MAX_HEIGHT = 400;
export const cardMinHeight = (windowHeight: number) =>
  Math.round(Math.min(CARD_MAX_HEIGHT, Math.max(CARD_MIN_HEIGHT, windowHeight * CARD_SCREEN_SHARE)));
