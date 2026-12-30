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

/**
 * `track`: eigene Spur innerhalb eines Bereichs, etwa „1 · 3 · 7“ und „Stapel · Habits · Stats“ im Kalender (Maria,
 * 2026-12-28). Ohne Angabe trennt nur der Bereich.
 */
export type SegmentEntry = { key: string; space?: SegmentSpace; track?: string };

/** Bereich eines Eintrags. Ohne Angabe gehört „Privat“ (`private`) zu Me & Myself, alles andere zu `shared`. */
export function spaceOf(entry: SegmentEntry): SegmentSpace {
  return entry.space ?? (entry.key === 'private' ? 'me' : 'shared');
}

const trackKey = (entry: SegmentEntry) => `${spaceOf(entry)}:${entry.track ?? ''}`;

/**
 * Teilt die Einträge in Spuren: Jeder Wechsel des Bereichs beginnt eine neue Spur. Ergebnis sind Listen von
 * Indizes in Lesereihenfolge, z. B. Privat, Gruppen, Kiez → [[0], [1, 2]].
 */
export function tracksOf(entries: readonly SegmentEntry[]): number[][] {
  const tracks: number[][] = [];
  entries.forEach((entry, i) => {
    const last = tracks[tracks.length - 1];
    if (last && trackKey(entries[last[0]]) === trackKey(entry)) last.push(i);
    else tracks.push([i]);
  });
  return tracks;
}

/**
 * Maße einer Spur: Polsterung je Reiter (normal und eng), Zuschlag des gewählten Reiters (normal und eng), Rand der
 * Spur. `tightExtra` fehlt in älteren Aufrufen und gilt dann wie `extra`.
 */
export type SegmentMetrics = { pad: number; tightPad: number; extra: number; tightExtra?: number; barPad: number };

/** Polsterung und Zuschlag, wie sie `fitSpacing` für die ganze Zeile festlegt */
export type SegmentSpacing = { pad: number; extra: number };

/**
 * Raumregel des Umschalters (Daria, 2026-12-02: „Umgang mit Raum“). Gemessen wird die Zeile, nicht der Bildschirm.
 * Fehlt Platz, gibt die ganze Zeile in Stufen ab, und nur so viel, wie fehlt:
 * 1. freier Platz (der Rest, den sonst alle Reiter zu gleichen Teilen bekommen),
 * 2. Polsterung jedes Reiters, auch des Eintrags allein auf seiner Spur, von `pad` bis `tightPad`,
 * 3. Zuschlag des gewählten Reiters, von `extra` bis `tightExtra`,
 * 4. erst dann die Beschriftung: Die längsten werden gekürzt (`labelCap`).
 * Alle Spuren geben gleich ab. Vorher behielt der Eintrag allein seine volle Polsterung, während daneben gekürzt wurde.
 *
 * `tracks`: Breiten der Beschriftungen je Spur. `gap`: Spalt zwischen zwei Spuren.
 */
/**
 * Breite, die der Umschalter braucht, damit keine Beschriftung gekürzt wird: Beschriftungen, volle Polsterung, Zuschlag
 * je Spur, Rand der Spuren und Spalt dazwischen. Die Suche neben dem Switch fragt das ab (Daria, 2026-12-21).
 */
export function fullWidth(tracks: number[][], gap: number, m: SegmentMetrics): number {
  const entries = tracks.reduce((a, t) => a + t.length, 0);
  const fixed = tracks.reduce((a, t) => a + t.reduce((b, c) => b + c, 0) + 2 * m.barPad, 0) + gap * Math.max(0, tracks.length - 1);
  return Math.ceil(fixed + 2 * m.pad * entries + 2 * m.extra * tracks.length);
}

export function fitSpacing(tracks: number[][], rowWidth: number, gap: number, m: SegmentMetrics): SegmentSpacing {
  const tightExtra = m.tightExtra ?? m.extra;
  const entries = tracks.reduce((a, t) => a + t.length, 0);
  const fixed = tracks.reduce((a, t) => a + t.reduce((b, c) => b + c, 0) + 2 * m.barPad, 0) + gap * Math.max(0, tracks.length - 1);
  const need = (pad: number, extra: number) => fixed + 2 * pad * entries + 2 * extra * tracks.length;
  // Auf halbe Pixel abgerundet, damit die Summe nie über die Zeile ragt
  const half = (v: number) => Math.floor(v * 2) / 2;
  const over = need(m.pad, m.extra) - rowWidth;
  if (over <= 0) return { pad: m.pad, extra: m.extra };
  const pad = Math.max(m.tightPad, half(m.pad - over / (2 * entries)));
  const left = need(pad, m.extra) - rowWidth;
  if (left <= 0) return { pad, extra: m.extra };
  return { pad, extra: Math.max(tightExtra, half(m.extra - left / (2 * tracks.length))) };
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

/** Kürzer als das wird keine Beschriftung gekürzt: „1“, „3“, „7“ blieben sonst leer (Kalender, 2026-12-29) */
export const UNCUT_LABEL = 24;

/**
 * Breite jeder Spur für `fitTracks` (Kalender, 2026-12-29). Jede Spur startet bei ihrer vollen Breite.
 * Bleibt Platz, bekommen die Spuren mit mehreren Reitern ihn nach dieser Breite; eine Spur mit nur einem Eintrag bleibt
 * so breit wie ihr Reiter. Fehlt Platz, geben nur Spuren mit kürzbaren Beschriftungen ab, nach deren Länge (Raumregel:
 * die längsten werden gekürzt). Vorher teilten sich die Spuren die Zeile ab null nach der Länge ihrer Wörter, ohne
 * Zuschlag und Rand: „1 · 3 · 7“ war gestaucht, 3 und 7 kaum zu sehen. Die Breiten stehen fest, statt sie Flexbox zu
 * überlassen, weil die gekürzten Beschriftungen erst aus der Breite der Spur folgen (`labelCap`).
 */
export function trackWidths(tracks: number[][], rowWidth: number, gap: number, spacing: SegmentSpacing, m: SegmentMetrics, selected?: number): number[] {
  const multi = tracks.map((t) => t.length > 1);
  const cuttable = tracks.map((t, n) => (multi[n] ? t.reduce((a, c) => a + Math.max(0, c - UNCUT_LABEL), 0) : 0));
  const plain = (t: number[]) => t.reduce((a, c) => a + c + 2 * spacing.pad, 0) + 2 * m.barPad;
  const widths = spread(tracks.map((t, n) => plain(t) + (cuttable[n] ? 0 : 2 * spacing.extra)));
  // Reicht die Spur mit der Wahl nicht für alle ihre Wörter samt Zuschlag, leihen ihr die Spuren ohne Wahl ihren festen
  // Zuschlag: Den brauchen sie nur, wenn sie selbst gewählt sind. Sonst stand bei „Stapel“ gewählt „Ha… St…“ (iPhone
  // 17e, normale Schrift, 2026-12-30). Passt es ohnehin, bleibt alles wie zuvor, damit beim Wechsel nichts springt.
  if (selected === undefined || selected < 0 || !cuttable[selected] || widths[selected] >= plain(tracks[selected]) + 2 * spacing.extra) return widths;
  return spread(tracks.map((t, n) => plain(t) + (n === selected ? 2 * spacing.extra : 0)));

  // Zuschlag für den Knopf nur dort fest, wo nichts gekürzt werden kann. Sonst holt sich der gewählte Reiter ihn von
  // seinen Nachbarn (`labelCap`), und die Spuren ohne Wahl halten keinen leeren Platz frei (Blatt F, 2026-12-29).
  function spread(basis: number[]) {
    const free = rowWidth - gap * Math.max(0, tracks.length - 1) - basis.reduce((a, b) => a + b, 0);
    if (free >= 0) {
      const share = basis.reduce((a, b, n) => a + (multi[n] ? b : 0), 0);
      return basis.map((b, n) => (multi[n] && share ? b + (free * b) / share : b));
    }
    const total = cuttable.reduce((a, b) => a + b, 0);
    return basis.map((b, n) => (total ? b - (Math.min(-free, total) * cuttable[n]) / total : b));
  }
}
