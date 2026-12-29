import type { DayRow } from '@kiezcoins/daten/data/dayRows';

/**
 * Vorschläge, wie sie gerade im Tag stehen (Blatt I). „Warum diese Zeit?“ liest hier, statt alles neu zu rechnen; nach
 * einem Neuladen der Seite fehlt der Eintrag, dann geht es zurück zum Tag.
 */
export const shownSuggestions = new Map<string, DayRow>();
