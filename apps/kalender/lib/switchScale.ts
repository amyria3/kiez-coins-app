/**
 * Schriftgröße der offenen Switch bei großer Systemschrift (Simulator am Mac, 2026-12-30: bei größter Schrift standen
 * dort „S… H… S…“ statt „Stapel · Habits · Stats“). Die Beschriftung wächst nur so weit mit, wie die ganze Reihe in eine
 * Zeile passt, und nie unter die normale Größe. Abstände bleiben, wie sie sind (Daria, 2026-12-12). Reicht auch die
 * normale Größe nicht, gilt die Regel wie bei normaler Schrift: Nicht gewählte Reiter werden gekürzt.
 *
 * - `room`: Breite der Zeile
 * - `frame`: was nicht von der Beschriftung abhängt (`segmentFrame`)
 * - `labels`: Breite aller Beschriftungen zusammen bei normaler Schrift
 * - `cap`: wie weit die Schrift höchstens wächst (Systemschrift, höchstens `MAX_FONT_SCALE`)
 *
 * Gibt den Faktor für `maxFontSizeMultiplier` zurück, auf 0,05 abgerundet. Ein Punkt Luft, weil Schrift nicht ganz
 * gleichmäßig mitwächst.
 */
export function labelScaleToFit(room: number, frame: number, labels: number, cap: number): number {
  if (cap <= 1 || room <= 0 || labels <= 0) return Math.max(1, cap);
  const fit = (room - frame - 1) / labels;
  if (fit >= cap) return cap;
  return Math.max(1, Math.floor(fit * 20) / 20);
}
