/**
 * Bildunterschrift je Foto (Maria Arkadieff, 2026-12-23, Migration 20261223001100): bei „Nur ein Bild“ mit zwei oder
 * drei Fotos optional eine kurze Zeile je Foto. Die Liste steht in der Reihenfolge der Fotos (Hauptfoto, dann die
 * weiteren); ein leerer Eintrag heißt, das Foto hat keine Unterschrift.
 */
export const PHOTO_CAPTION_MAX = 200;

/** Unterschrift an Stelle `index` setzen; die Liste wächst bis zu dieser Stelle mit leeren Einträgen */
export function setCaption(captions: string[] | undefined, index: number, value: string): string[] {
  const next = [...(captions ?? [])];
  while (next.length <= index) next.push('');
  next[index] = value;
  return next;
}

/** Foto an Stelle `index` entfernt: Seine Unterschrift geht mit, die folgenden rücken nach */
export const withoutCaption = (captions: string[] | undefined, index: number): string[] | undefined =>
  captions ? captions.filter((_, i) => i !== index) : undefined;

/** Zum Speichern: so viele Einträge wie Fotos, getrimmt. Leer, wenn kein Foto eine Unterschrift hat. */
export function captionsFor(captions: string[] | undefined, slides: number): string[] {
  const list = Array.from({ length: Math.min(3, slides) }, (_, i) => (captions?.[i] ?? '').trim().slice(0, PHOTO_CAPTION_MAX));
  return slides > 1 && list.some(Boolean) ? list : [];
}
