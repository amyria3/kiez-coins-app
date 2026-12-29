/**
 * Rollt eine Fläche nur wegen ihres Abstands am Ende? (Maria, 2026-12-29: „wenn nur noch Padding sichtbar wäre beim
 * Scrollen nicht scrollen lassen“). Reine Rechnung für `components/Scroll.tsx`, getestet in tests/scrollEnd.test.ts.
 */
type Pad = {
  padding?: unknown;
  paddingVertical?: unknown;
  paddingHorizontal?: unknown;
  paddingBottom?: unknown;
  paddingRight?: unknown;
  paddingEnd?: unknown;
};

/** Polster am Ende des Inhalts in Rollrichtung (unten, waagerecht rechts); Prozentangaben zählen nicht */
export function endPadding(style: Pad | null | undefined, horizontal?: boolean | null): number {
  const s = style ?? {};
  const pick = (...v: unknown[]) => {
    for (const x of v) if (x != null) return typeof x === 'number' ? x : 0;
    return 0;
  };
  return horizontal
    ? pick(s.paddingRight, s.paddingEnd, s.paddingHorizontal, s.padding)
    : pick(s.paddingBottom, s.paddingVertical, s.padding);
}

/**
 * Passt der Inhalt ohne Abstand am Ende in die Fläche? Erst wenn beide Maße da sind; ein halber Punkt Rundung bleibt
 * ohne Folgen.
 */
export function fitsWithoutEnd(box: number, content: number, end: number): boolean {
  return box > 0 && content > 0 && content - end <= box + 0.5;
}
