// Sprüche des Katers, gemeinsam mit der Website (/kater). Quelle: src/data/kater-sprueche.json.
// Ein Eintrag oder beliebig viele; Text allein oder mit Aktion (fegen, winken, brille, stampfen).
import raw from './kater-sprueche.json';
import type { FaceExpression } from './faceExpression';

export type KaterAction = 'fegen' | 'winken' | 'brille' | 'stampfen';
export type KaterSaying = { text: string; aktion?: KaterAction };
type SayingList = 'hallo' | 'sprueche';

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
 * Satz des Katers zum Stimmungsknopf „Schau mich an“ (Maria Arkadieff, 2026-12-22): aus den Listen „gesicht-…“ der
 * Spruchdatei, je sichtbarer Ausdruck. Feste Sätze statt KI, damit der Kater nie ein Gefühl rät.
 */
export function faceSaying(expression: FaceExpression): string {
  const entries = (raw as unknown as Record<string, (string | KaterSaying)[] | undefined>)[`gesicht-${expression}`] ?? [];
  const texts = entries.map((e) => (typeof e === 'string' ? e : e.text)).filter(Boolean);
  if (!texts.length) return expression === 'niemand' ? 'Ich sehe niemanden.' : 'Hab Dich gesehen.';
  return texts[Math.floor(Math.random() * texts.length)];
}
