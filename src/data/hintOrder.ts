/**
 * Hinweise in der App nacheinander (2026-12-23, Konzept-Prüfung der Benachrichtigungen): Fünf Kater-Konversationen
 * warten unabhängig voneinander auf ihren Moment, oben (Installieren, neue Version, Neuigkeit) und unten (Glocke,
 * angenommene Einladung). Ohne Reihenfolge standen nach einem Release oder beim ersten Start zwei zugleich da. Jetzt
 * zeigt die App immer nur einen, den ersten dieser Liste, der gerade etwas zu sagen hat; ist er geschlossen, kommt der
 * nächste.
 *
 * 1. Neue Version: Ohne sie fehlen Funktionen oder die App geht nicht mehr.
 * 2. Einladung angenommen: Antwort auf etwas, das die Person gerade getan hat.
 * 3. Glocke: Ohne Mitteilungen kommen Nachrichten und Termine nicht an.
 * 4. Neuigkeit
 * 5. Installieren (Web-App auf den Home-Bildschirm)
 */
export const HINT_ORDER = ['update', 'invite', 'push', 'news', 'install'] as const;
export type HintName = (typeof HINT_ORDER)[number];

/** Welcher Hinweis gerade dran ist; `null`, wenn keiner etwas zu sagen hat */
export function hintInTurn(wanting: ReadonlySet<HintName>): HintName | null {
  return HINT_ORDER.find((name) => wanting.has(name)) ?? null;
}
