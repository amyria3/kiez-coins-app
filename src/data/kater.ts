// Sprüche des Katers, gemeinsam mit der Website (/kater). Quelle: src/data/kater-sprueche.json.
// Ein Eintrag oder beliebig viele; Text allein oder mit Aktion (fegen, winken, brille, stampfen).
import raw from './kater-sprueche.json';
import { FACE_GUESS, type FaceExpression } from './faceExpression';
import { t } from '@kiezcoins/sprache/texts';

export type KaterAction = 'fegen' | 'winken' | 'brille' | 'stampfen';
export type KaterSaying = { text: string; aktion?: KaterAction };
type SayingList = 'hallo' | 'sprueche' | 'wiederkommen';

const listen = raw as unknown as Record<SayingList, (string | KaterSaying)[]>;
const lastShown: Partial<Record<SayingList, number>> = {};

/** Zufälliger Spruch, möglichst nicht zweimal hintereinander derselbe */
export function katerSaying(list: SayingList): KaterSaying | null {
  const entries = (listen[list] ?? []).map((e) => (typeof e === 'string' ? { text: e } : e));
  if (!entries.length) return list === 'hallo' ? katerSaying('sprueche') : null;
  let i = Math.floor(Math.random() * entries.length);
  if (entries.length > 1 && i === lastShown[list]) i = (i + 1) % entries.length;
  lastShown[list] = i;
  return entries[i];
}

/**
 * Frage des Katers nach „Gesicht zeigen“ ohne Modell (Hallo im Onboarding), in Marias Wortlaut vom 2026-12-22:
 * „Du wirkst auf mich ein wenig … . Liege ich richtig oder falsch?“ Im Gespräch formuliert das Modell sie selbst.
 */
export function faceGuessLine(expression: FaceExpression): string {
  if (expression === 'niemand') return t('Ich sehe niemanden. Bist Du noch da?');
  return t('Du wirkst auf mich ein wenig {wie}. Liege ich richtig oder falsch?', { wie: t(FACE_GUESS[expression]) });
}
