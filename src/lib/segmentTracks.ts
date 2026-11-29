/**
 * Reine Logik des Umschalters (`Segments`, 2026-11-30): Welche Einträge teilen sich eine Spur, und wo liegt jeder
 * Reiter, wenn er gewählt ist. Ohne React Native, damit `tests/segmentTracks.test.ts` sie prüfen kann.
 *
 * Regel (Designsystem, „Umschalter“): Ein Umschalter trennt seine Einträge nur dort in eigene Spuren, wo der Bereich
 * wechselt. „Me & Myself“ (Privat, Routine, Meine Struktur, Mein Feed) ist ein Bereich, Gruppen, Kiez und Überall
 * sind der andere. Einträge desselben Bereichs liegen auf einer Spur. Der Knopf springt über den Spalt.
 */

/** Bereich eines Eintrags: `me` = Me & Myself (gelb), `shared` = alles, was andere sehen */
export type SegmentSpace = 'me' | 'shared';

export type SegmentEntry = { key: string; space?: SegmentSpace };

/** Bereich eines Eintrags. Ohne Angabe gehört „Privat“ (`private`) zu Me & Myself, alles andere zu `shared`. */
export function spaceOf(entry: SegmentEntry): SegmentSpace {
  return entry.space ?? (entry.key === 'private' ? 'me' : 'shared');
}

/**
 * Teilt die Einträge in Spuren: Jeder Wechsel des Bereichs beginnt eine neue Spur. Ergebnis sind Listen von
 * Indizes in Lesereihenfolge, z. B. Privat, Gruppen, Kiez → [[0], [1, 2]].
 */
export function tracksOf(entries: readonly SegmentEntry[]): number[][] {
  const tracks: number[][] = [];
  entries.forEach((entry, i) => {
    const last = tracks[tracks.length - 1];
    if (last && spaceOf(entries[last[0]]) === spaceOf(entry)) last.push(i);
    else tracks.push([i]);
  });
  return tracks;
}

/** Maße einer Spur: Polsterung je Reiter (normal und eng), Zuschlag des gewählten Reiters, Rand der Spur */
export type SegmentMetrics = { pad: number; tightPad: number; extra: number; barPad: number };

/** Seitliche Polsterung der Reiter: normal, oder eng, wenn der Platz mit normaler Polsterung nicht reicht. */
export function segmentPad(content: number[], barWidth: number, m: SegmentMetrics) {
  const need = content.reduce((a, c) => a + c + 2 * m.pad, 2 * m.extra);
  return need > barWidth - 2 * m.barPad ? m.tightPad : m.pad;
}

/**
 * Größte Beschriftungsbreite der nicht gewählten Reiter, wenn der gewählte `k` ganz bleiben soll.
 * Gekürzt werden nur die längsten, alle auf dieselbe Höchstbreite; kurze bleiben ganz (Daria, 2026-11-10).
 */
export function labelCap(content: number[], k: number | null, barWidth: number, pad: number, m: SegmentMetrics) {
  const inner = barWidth - 2 * m.barPad;
  // `k` = null: Die Wahl liegt auf einer anderen Spur. Dann braucht hier kein Reiter den Zuschlag.
  let room = inner - content.length * 2 * pad - (k === null ? 0 : 2 * m.extra + content[k]);
  const others = content.filter((_, j) => j !== k).sort((a, b) => a - b);
  for (let i = 0; i < others.length; i++) {
    const left = others.length - i;
    if (others[i] * left > room) return Math.max(0, room / left);
    room -= others[i];
  }
  return Infinity;
}

/**
 * Lage und Breite jedes Reiters einer Spur, wenn er gewählt ist, gezählt vom Anfang der Spur.
 * Rechnet wie Flexbox: Grundbreite = Inhalt (höchstens `labelCap`) + Polsterung, freier Platz zu gleichen Teilen.
 */
export function restLayouts(content: number[], barWidth: number, pad: number, m: SegmentMetrics) {
  const inner = barWidth - 2 * m.barPad;
  return content.map((_, k) => {
    const cap = labelCap(content, k, barWidth, pad, m);
    const basis = content.map((c, j) => (j === k ? c + 2 * pad + 2 * m.extra : Math.min(c, cap) + 2 * pad));
    const free = Math.max(0, inner - basis.reduce((a, b) => a + b, 0));
    const width = (j: number) => basis[j] + free / basis.length;
    let x = m.barPad;
    for (let j = 0; j < k; j++) x += width(j);
    return { x, width: width(k) };
  });
}
