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

/** Teile eines Textes zum Veröffentlichen; `null`, wenn er in einen Post passt. Leere Blätter am Ende fallen weg. */
export function partsToPublish(pages?: string[]): string[][] | null {
  if (!pages) return null;
  const all = pages.slice(0, MAX_SHEETS);
  while (all.length > 1 && !all[all.length - 1].trim()) all.pop();
  return all.length > PAGES_PER_POST ? splitParts(all) : null;
}

export type PartInfo = { part: number; count: number; nextId?: string };

/** Sticker kleben auf dem ersten Blatt, also nur am ersten Post einer Reihe (Maria Arkadieff, 21.12.2026) */
export const laterPart = (series?: PartInfo): { stickers?: undefined } => (series && series.part > 1 ? { stickers: undefined } : {});

/**
 * Legt einen langen Text als mehrere Posts an, vom letzten Teil zum ersten: So kennt jeder Teil den nächsten, und
 * Teil 1 ist der neueste und steht im Feed oben. `create` legt einen Teil an und gibt seine id zurück. Passt der Text
 * in einen Post, legt es einen gewöhnlichen Post an. Gibt die id von Teil 1 zurück.
 */
export async function createInParts(
  pages: string[] | undefined,
  create: (pages: string[] | undefined, series?: PartInfo) => Promise<string>,
): Promise<string> {
  const parts = partsToPublish(pages);
  if (!parts) return create(pages);
  let nextId: string | undefined;
  for (let i = parts.length - 1; i >= 0; i--) nextId = await create(parts[i], { part: i + 1, count: parts.length, nextId });
  return nextId!;
}
