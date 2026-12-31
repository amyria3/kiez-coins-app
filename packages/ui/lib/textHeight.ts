/** Was `textHeight` vom Eingabefeld im Browser braucht (Teil eines HTMLTextAreaElement) */
export type MeasuredNode = {
  style: { height: string; minHeight: string; flexGrow: string; flexBasis: string };
  scrollHeight: number;
  offsetHeight: number;
  clientHeight: number;
};

/**
 * Höhe, die ein mehrzeiliges Feld im Browser für seinen Text braucht: Text samt Innenabstand und Rand. Das Feld wird
 * dafür kurz auf 0 gesetzt und darf dabei nicht mitwachsen: Füllt es seine Spalte (`fill`, flex: 1), wäre scrollHeight
 * sonst die gestreckte Höhe, und mit dem Rand obendrauf (doppelte Pixeldichte: 2 × 1,5 = 3) wüchse es bei jeder Messung
 * weiter, bis es über die ganze Seite reichte (Maria Arkadieff, 2026-12-30: „Wieso habe ich hier derart viel Platz im
 * Input?“). Danach steht alles wieder, wie es war.
 */
export function textHeight(node: MeasuredNode): number {
  const { height, minHeight, flexGrow, flexBasis } = node.style;
  node.style.height = '0px';
  node.style.minHeight = '0px';
  node.style.flexGrow = '0';
  node.style.flexBasis = 'auto';
  const h = node.scrollHeight + (node.offsetHeight - node.clientHeight);
  node.style.height = height;
  node.style.minHeight = minHeight;
  node.style.flexGrow = flexGrow;
  node.style.flexBasis = flexBasis;
  return h;
}
