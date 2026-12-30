import type { FoundEvent } from '@kiezcoins/daten/data/messageEvents';

/**
 * Vorlage für „Neuer Termin“ aus einer Nachricht, die der Kalender nicht selbst lesen konnte (Seite „Aus einer
 * Nachricht“ › „Selbst eintragen“). Nur im Speicher der laufenden App: Die Nachricht enthält Worte anderer Menschen
 * und gehört nicht in die Adresse oder auf die Festplatte.
 */
type Draft = { want: string; description?: string; nothingFound?: boolean } & Partial<FoundEvent>;
let draft: Partial<Draft> = {};
let timer: ReturnType<typeof setTimeout> | undefined;

/** Länger als 15 Minuten hält der Kalender keine Nachricht fest (Datenschutz › Termine aus Nachrichten) */
export const MESSAGE_TTL_MS = 15 * 60 * 1000;

/** `nothingFound`: Das Lesen fand keinen Termin, das Formular sagt es oben */
export function setMessageDraft(d: Draft): void {
  draft = d;
  clearTimeout(timer);
  timer = setTimeout(() => (draft = {}), MESSAGE_TTL_MS);
}

/** Holt die Vorlage einmal ab */
export function takeMessageDraft(): Draft | undefined {
  const d = draft;
  draft = {};
  clearTimeout(timer);
  return d.want !== undefined ? (d as Draft) : undefined;
}
