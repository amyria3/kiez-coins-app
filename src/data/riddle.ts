// Rätsel (Daria, 10.12.2026): „Man bekommt ein Foto oder einen Textpost, wenn man ein Wort oder einen kurzen Satz
// eingibt. Die Person, die das erstellt, sollte Varianten optional hinzufügen können, damit Schreibweisen oder
// Satzstellung eventuell aufgefangen werden.“
//
// Ob eine Lösung stimmt, entscheidet nur der Server (solve_riddle, Migration 20261210000100). Die App rechnet dieselbe
// Normalisierung nach, um beim Erstellen zu sagen, wann eine Variante nicht nötig ist. Reines TypeScript, getestet in
// tests/riddle.test.ts.

/** Eingaben im Formular. `on`: Schalter „Als Rätsel posten“. */
export type RiddleDraft = { on: boolean; question: string; answer: string; variants: string[] };

export const emptyRiddle = (): RiddleDraft => ({ on: false, question: '', answer: '', variants: [] });

export const RIDDLE_QUESTION_MAX = 300;
export const RIDDLE_ANSWER_MAX = 200;
/** Lösung und Varianten zusammen (Bedingung in `riddles.answers`) */
export const RIDDLE_ANSWERS_MAX = 20;

// Wie translate() in riddle_normalize: ein Zeichen links, eines rechts
const FROM = 'àáâãåāăąçćčďđèéêëēėęěğìíîïīįıłñńňòóôõøōőœřśšşťùúûůūűųýÿźżž';
const TO = 'aaaaaaaacccddeeeeeeeegiiiiiiilnnnoooooooorssstuuuuuuuyyzzz';
const MAP = new Map([...FROM].map((c, i) => [c, TO[i]]));

/**
 * Wie riddle_normalize: Groß und klein, Umlaute (ä = ae, ß = ss), Akzente, Satzzeichen und Leerzeichen zählen nicht.
 * Kyrillisch und andere Schriften bleiben, wie sie sind (nur klein).
 */
export function normalizeGuess(value: string): string {
  const lower = value.normalize('NFC').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  const plain = [...lower].map((c) => MAP.get(c) ?? c).join('');
  return plain.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Was fehlt, damit das Rätsel gepostet werden kann */
export function riddleProblem(d: RiddleDraft): 'question' | 'answer' | undefined {
  if (!d.on) return undefined;
  if (!d.question.trim()) return 'question';
  if (!normalizeGuess(d.answer)) return 'answer';
  return undefined;
}

/**
 * Für das Speichern: Frage und Lösungen, die Lösung zuerst. Leere Varianten und solche, die ohnehin als richtig zählen,
 * fallen weg. Ohne Schalter `undefined`.
 */
export function riddleInput(d: RiddleDraft): { question: string; answers: string[] } | undefined {
  if (!d.on) return undefined;
  const seen = new Set<string>();
  const answers: string[] = [];
  for (const a of [d.answer, ...d.variants]) {
    const key = normalizeGuess(a);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    answers.push(a.trim());
  }
  return { question: d.question.trim(), answers: answers.slice(0, RIDDLE_ANSWERS_MAX) };
}

/** Diese Variante zählt schon, weil sie sich nur in Groß und klein, Umlauten oder Satzzeichen unterscheidet */
export function variantCoveredBy(d: RiddleDraft, index: number): boolean {
  const key = normalizeGuess(d.variants[index] ?? '');
  if (!key) return false;
  return [d.answer, ...d.variants.slice(0, index)].some((a) => normalizeGuess(a) === key);
}

/** Aus einem gespeicherten Entwurf zurück ins Formular */
export function riddleDraftOf(riddle?: { question: string; answers?: string[] }): RiddleDraft {
  if (!riddle) return emptyRiddle();
  const [answer = '', ...variants] = riddle.answers ?? [];
  return { on: true, question: riddle.question, answer, variants };
}
