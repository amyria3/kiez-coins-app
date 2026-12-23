/**
 * Maße der geladenen Schriften, je Anteil der Schriftgröße, ausgelesen aus den Schriftdateien (hhea ascent/descent,
 * OS/2 sxHeight). Zum Ausrichten von Text an Kanten: Ein Text beginnt dort, wo seine Kleinbuchstaben beginnen, nicht
 * an der Oberkante seiner Zeile (Maria, 2026-12-21: „bei Text immer die Line-Height so setzen, dass die kleinen
 * Buchstaben die Höhe ausfüllen“).
 */
const METRICS: Record<string, { ascent: number; descent: number; xHeight: number }> = {
  InterTight_600SemiBold: { ascent: 0.969, descent: 0.241, xHeight: 0.546 },
  Inter_300Light: { ascent: 0.969, descent: 0.241, xHeight: 0.546 },
  Inter_400Regular: { ascent: 0.969, descent: 0.241, xHeight: 0.546 },
  Inter_500Medium: { ascent: 0.969, descent: 0.241, xHeight: 0.546 },
  Inter_600SemiBold: { ascent: 0.969, descent: 0.241, xHeight: 0.546 },
  Karla_300Light: { ascent: 0.917, descent: 0.252, xHeight: 0.474 },
  Karla_300Light_Italic: { ascent: 0.917, descent: 0.252, xHeight: 0.474 },
  Karla_400Regular: { ascent: 0.917, descent: 0.252, xHeight: 0.478 },
  Karla_400Regular_Italic: { ascent: 0.917, descent: 0.252, xHeight: 0.478 },
  Karla_500Medium: { ascent: 0.917, descent: 0.252, xHeight: 0.481 },
  Karla_600SemiBold: { ascent: 0.917, descent: 0.252, xHeight: 0.484 },
  SpaceGrotesk_300Light: { ascent: 0.984, descent: 0.292, xHeight: 0.486 },
  SpaceGrotesk_400Regular: { ascent: 0.984, descent: 0.292, xHeight: 0.486 },
  SpaceGrotesk_500Medium: { ascent: 0.984, descent: 0.292, xHeight: 0.486 },
  SpaceGrotesk_600SemiBold: { ascent: 0.984, descent: 0.292, xHeight: 0.486 },
  SpaceMono_400Regular: { ascent: 1.12, descent: 0.361, xHeight: 0.496 },
  Unbounded_300Light: { ascent: 0.995, descent: 0.245, xHeight: 0.563 },
  Unbounded_500Medium: { ascent: 0.995, descent: 0.245, xHeight: 0.569 },
};

/**
 * Abstand von der Oberkante der Zeile bis zur Oberkante der Kleinbuchstaben (x-Höhe) der ersten Zeile. Mit diesem Wert
 * als negativem Abstand oben steht ein Text mit seinen Kleinbuchstaben auf einer Kante, so wie ein Kasten mit seinem
 * Rand. Unbekannte Schrift: 0, der Text bleibt, wo er ist.
 */
export function xHeightTop(style: { fontFamily?: string; fontSize?: number; lineHeight?: number }): number {
  const m = style.fontFamily ? METRICS[style.fontFamily] : undefined;
  if (!m || !style.fontSize) return 0;
  const size = style.fontSize;
  const line = style.lineHeight ?? (m.ascent + m.descent) * size;
  return Math.round((line - (m.ascent + m.descent) * size) / 2 + (m.ascent - m.xHeight) * size);
}

/**
 * Abstand von der Grundlinie der letzten Zeile bis zur Unterkante ihrer Zeile (halber Durchschuss plus Unterlänge).
 * Mit diesem Wert als Abstand unten steht ein Kasten neben dem Text auf dessen Grundlinie, nicht auf der Unterlänge
 * von „y“ oder „g“ (Maria, 2026-12-21: „Alignment – immer die base, nie die Großbuchstaben oder die Ypsilons“).
 * Unbekannte Schrift: 0.
 */
export function baselineBottom(style: { fontFamily?: string; fontSize?: number; lineHeight?: number }): number {
  const m = style.fontFamily ? METRICS[style.fontFamily] : undefined;
  if (!m || !style.fontSize) return 0;
  const size = style.fontSize;
  const line = style.lineHeight ?? (m.ascent + m.descent) * size;
  return Math.round((line - (m.ascent + m.descent) * size) / 2 + m.descent * size);
}
