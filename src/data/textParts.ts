/**
 * Lange Texte auf mehrere Posts verteilen (Daria, 01.12.2026). Ein Text-Post hat höchstens `PAGES_PER_POST` Blätter.
 * Schreibt jemand weiter, geht der Text als nächster Post weiter, höchstens `MAX_PARTS` Posts. Ein Post endet nie
 * mitten im Satz: Das letzte Blatt eines Posts bricht am Ende eines Satzes oder Absatzes um.
 */
export const PAGES_PER_POST = 10;
export const MAX_PARTS = 5;
export const MAX_SHEETS = PAGES_PER_POST * MAX_PARTS;

/** Blätter eines Textes, aufgeteilt auf Posts */
export function splitParts(pages: string[]): string[][] {
  const parts: string[][] = [];
  for (let i = 0; i < pages.length; i += PAGES_PER_POST) parts.push(pages.slice(i, i + PAGES_PER_POST));
  return parts.length ? parts : [['']];
}

/** Welcher Post und welches Blatt darin zu einem Blatt im ganzen Text gehört, beide ab 0 */
export const partOf = (sheet: number) => ({ part: Math.floor(sheet / PAGES_PER_POST), page: sheet % PAGES_PER_POST });

/** Letztes Blatt eines Posts, aber nicht das letzte überhaupt: Hier endet ein Post, und der nächste beginnt */
export const endsPart = (sheet: number) => (sheet + 1) % PAGES_PER_POST === 0 && sheet + 1 < MAX_SHEETS;

// Satzende: Punkt, Ausrufe-, Fragezeichen oder Auslassung, wahlweise mit schließendem Anführungszeichen oder Klammer
const SENTENCE_END = /[.!?…]["'»«“”)\]]*$/;

/**
 * Stelle, an der ein Post endet: das letzte Satz- oder Absatzende bis `limit` (Zeichen, die aufs Blatt passen).
 * Gibt die Länge des Teils zurück, der bleibt, ohne das Leerzeichen danach; `-1`, wenn bis dahin kein Satz endet.
 */
export function sentenceCut(text: string, limit: number): number {
  for (let i = Math.min(limit, text.length - 1); i > 0; i--) {
    if (!/\s/.test(text[i])) continue;
    const before = text.slice(0, i).trimEnd();
    if (!before) continue;
    if (text[i] === '\n' || SENTENCE_END.test(before)) return before.length;
  }
  return -1;
}

/** Länge des ersten ganzen Satzes oder Absatzes; `-1`, wenn im Text noch keiner endet */
export function firstSentence(text: string): number {
  for (let i = 1; i < text.length; i++) {
    if (!/\s/.test(text[i])) continue;
    const before = text.slice(0, i).trimEnd();
    if (!before.trim()) continue;
    if (text[i] === '\n' || SENTENCE_END.test(before)) return before.length;
  }
  return -1;
}
