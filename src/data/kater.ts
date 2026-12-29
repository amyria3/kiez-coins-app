// Sprüche des Katers: liegen im Paket `@kiezcoins/sprache` (kater.ts, kater-sprueche.json), auch für den Kalender.
import { FACE_GUESS, type FaceExpression } from './faceExpression';
import { t } from '@kiezcoins/sprache/texts';

export { katerSaying, type KaterAction, type KaterSaying } from '@kiezcoins/sprache/kater';

/**
 * Frage des Katers nach „Gesicht zeigen“ ohne Modell (Hallo im Onboarding), in Marias Wortlaut vom 2026-12-22:
 * „Du wirkst auf mich ein wenig … . Liege ich richtig oder falsch?“ Im Gespräch formuliert das Modell sie selbst.
 */
export function faceGuessLine(expression: FaceExpression): string {
  if (expression === 'niemand') return t('Ich sehe niemanden. Bist Du noch da?');
  return t('Du wirkst auf mich ein wenig {wie}. Liege ich richtig oder falsch?', { wie: t(FACE_GUESS[expression]) });
}
