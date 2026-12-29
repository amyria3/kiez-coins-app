import type { FoundEvent } from '@kiezcoins/daten/data/messageEvents';

/**
 * Vorlage für „Neuer Termin“ aus einer Nachricht, die der Kalender nicht selbst lesen konnte (Seite „Aus einer
 * Nachricht“ › „Selbst eintragen“). Nur im Speicher der laufenden App: Die Nachricht enthält Worte anderer Menschen
 * und gehört nicht in die Adresse oder auf die Festplatte.
 */
let draft: Partial<FoundEvent> & { want?: string } = {};

export function setMessageDraft(d: { want: string; description?: string } & Partial<FoundEvent>): void {
  draft = d;
}

/** Holt die Vorlage einmal ab */
export function takeMessageDraft(): ({ want: string; description?: string } & Partial<FoundEvent>) | undefined {
  const d = draft;
  draft = {};
  return d.want !== undefined ? (d as { want: string } & Partial<FoundEvent>) : undefined;
}
