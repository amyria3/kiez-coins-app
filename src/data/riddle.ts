// Rätsel (Daria, 10.12.2026): „Man bekommt ein Foto oder einen Textpost, wenn man ein Wort oder einen kurzen Satz
// eingibt. Die Person, die das erstellt, sollte Varianten optional hinzufügen können, damit Schreibweisen oder
// Satzstellung eventuell aufgefangen werden.“
//
// Ob eine Lösung stimmt, entscheidet nur der Server (solve_riddle, Migration 20261210000100). Die App rechnet dieselbe
// Normalisierung nach, um beim Erstellen zu sagen, wann eine Variante nicht nötig ist. Reines TypeScript, getestet in
// tests/riddle.test.ts.

import type { PlacedSticker } from './stickerPlacement';
import type { ImageSource } from './types';

/**
 * Eingaben im Formular. `on`: Rätsel ist gewählt. Seit 12.12.2026 gestaltbar (Daria: „Sowohl den Rätselpost als auch
 * den Belohnungspost gestalten können, unter anderem mit den Aufklebern“): Das Rätselblatt hat Schrift und Sticker,
 * die Belohnung ist ein Blatt mit Schrift und Stickern (Standard, „wahrscheinlich eher Text“) oder ein Bild mit Stickern
 * und Text darunter. Foto und Text darunter teilt sich das Formular mit Bild und Text (ComposeContent).
 */
export type RiddleDraft = {
  on: boolean;
  question: string;
  answer: string;
  variants: string[];
  /** Frage auf dem Blatt (Standard) oder mit Bild, Text darunter (Daria, 12.12.2026, „Ja, Bild an der Frage“) */
  questionKind?: RewardKind;
  /** Bild an der Frage: neu gewählt (`questionPhoto`) oder schon im Entwurf gespeichert (`questionImagePath`) */
  questionPhoto?: ImageSource;
  questionImagePath?: string;
  /** Das gespeicherte Bild, wie es geladen wurde: Ist `questionPhoto` noch dasselbe, bleibt der Pfad */
  questionPhotoSaved?: ImageSource;
  /** Schrift des Rätselblatts im Format von `sheet_font` */
  font?: string;
  /** Auf dem Blatt oder dem Bild der Frage */
  stickers?: PlacedSticker[];
  reward?: RewardKind;
  rewardPages?: string[];
  rewardFont?: string;
  /** Auf dem Belohnungsblatt oder dem Belohnungsbild */
  rewardStickers?: PlacedSticker[];
};

export type RewardKind = 'text' | 'photo';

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
export function riddleProblem(d: RiddleDraft): 'questionPhoto' | 'question' | 'answer' | undefined {
  if (!d.on) return undefined;
  if (d.questionKind === 'photo' && !d.questionPhoto) return 'questionPhoto';
  if (!d.question.trim()) return 'question';
  if (!normalizeGuess(d.answer)) return 'answer';
  return undefined;
}

/**
 * Für das Speichern: Frage und Lösungen, die Lösung zuerst. Leere Varianten und solche, die ohnehin als richtig zählen,
 * fallen weg. Ohne Schalter `undefined`.
 */
export function riddleInput(
  d: RiddleDraft,
): { question: string; answers: string[]; font?: string; stickers?: PlacedSticker[]; image?: { photo?: ImageSource; path?: string } | null } | undefined {
  if (!d.on) return undefined;
  const seen = new Set<string>();
  const answers: string[] = [];
  for (const a of [d.answer, ...d.variants]) {
    const key = normalizeGuess(a);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    answers.push(a.trim());
  }
  return {
    question: d.question.trim(),
    answers: answers.slice(0, RIDDLE_ANSWERS_MAX),
    ...(d.font && d.font !== 'inter' && d.questionKind !== 'photo' ? { font: d.font } : {}),
    ...(d.stickers?.length ? { stickers: d.stickers } : {}),
    ...(d.questionKind === 'photo' && d.questionPhoto
      ? { image: d.questionImagePath && d.questionPhoto === d.questionPhotoSaved ? { path: d.questionImagePath } : { photo: d.questionPhoto } }
      : d.questionImagePath
        ? { image: null }
        : {}),
  };
}

/** Diese Variante zählt schon, weil sie sich nur in Groß und klein, Umlauten oder Satzzeichen unterscheidet */
export function variantCoveredBy(d: RiddleDraft, index: number): boolean {
  const key = normalizeGuess(d.variants[index] ?? '');
  if (!key) return false;
  return [d.answer, ...d.variants.slice(0, index)].some((a) => normalizeGuess(a) === key);
}

/** Aus einem gespeicherten Entwurf zurück ins Formular */
export function riddleDraftOf(riddle?: {
  question: string;
  answers?: string[];
  font?: string;
  stickers?: PlacedSticker[];
  image?: ImageSource;
  imagePath?: string;
}): RiddleDraft {
  if (!riddle) return emptyRiddle();
  const [answer = '', ...variants] = riddle.answers ?? [];
  return {
    on: true,
    question: riddle.question,
    answer,
    variants,
    ...(riddle.font ? { font: riddle.font } : {}),
    ...(riddle.stickers?.length ? { stickers: riddle.stickers } : {}),
    ...(riddle.imagePath
      ? { questionKind: 'photo' as const, questionImagePath: riddle.imagePath, questionPhoto: riddle.image, questionPhotoSaved: riddle.image }
      : {}),
  };
}

/** Belohnung eines Entwurfs zurück ins Formular: mit Foto ein Bild, sonst ein Blatt */
export function rewardDraftOf(c: { image?: unknown; pages?: string[]; sheetFont?: string; stickers?: PlacedSticker[] }): Partial<RiddleDraft> {
  const stickers = c.stickers?.length ? { rewardStickers: c.stickers } : {};
  if (c.image) return { reward: 'photo', ...stickers };
  return { reward: 'text', rewardPages: c.pages?.length ? c.pages : [''], rewardFont: c.sheetFont ?? 'inter', ...stickers };
}

/**
 * Was als Belohnung gespeichert wird. Blatt: Seiten mit Schrift, Sticker auf dem ersten Blatt. Bild: Foto mit Stickern,
 * der Text steht darunter. `missing`: Es gibt noch nichts zu belohnen.
 */
export function rewardOf<P>(d: RiddleDraft, photo: P | undefined, text: string) {
  const stickers = d.rewardStickers?.length ? d.rewardStickers : undefined;
  if (d.reward === 'photo') return { kind: 'photo' as const, photo, text, stickers, missing: !photo };
  const pages = d.rewardPages ?? [''];
  const missing = !pages.join(' ').trim();
  return { kind: 'text' as const, pages, sheetFont: d.rewardFont ?? 'inter', stickers, missing };
}
