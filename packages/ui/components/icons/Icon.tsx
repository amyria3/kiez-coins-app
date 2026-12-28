import { memo } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { isRtl } from '@kiezcoins/sprache/texts';

import { useLook, appLook } from '@kiezcoins/ui/theme/look';
import { color as themeColor, size as themeSize } from '@kiezcoins/ui/theme/tokens';
import { klartextSvgs } from './klartextSvgs';
import { lineSvgs } from './lineSvgs';
import { inkSpan } from './ink';
import { iconSvgs, type IconName } from './svgs';

type IconProps = {
  name: IconName;
  color?: string;
  /** Höhe in pt; Breite skaliert mit. Ohne Angabe Originalgröße aus Figma. */
  size?: number;
  /** Waagerecht gespiegelt, z. B. die Hand „this-way“ als Zurück (Daria, 27.10.2026). In Arabisch und Hebräisch zeigt sie dann wieder nach rechts. */
  flip?: boolean;
};

/** Alle Icons etwas größer als angegeben (Daria, 21.10.2026), die Kamera nur leicht */
export const ICON_SCALE = 1.5;
/** Luft rund um ein Linien-Icon in pt, Teil seines Platzes im Layout (Regel „Icons nie abschneiden“) */
export const ICON_AIR = 2;
const CAMERA_SCALE = 1.2;
/** Linien-Icons im Look Mono: etwas kleiner als Darias Icons (×1,5), da sie die Fläche voll ausnutzen */
export const LINE_SCALE = 1.3;
/** Optische Angleichung (Daria): Zahnrad größer (22.10.2026), Schalter 20 % kleiner (25.10.2026).
 *  Freundschaften: neues Icon mit zwei Figuren (Daria, 2026-11-17), schmaler als die Nachbarn, daher 25 % größer */
const OPTICAL: Partial<Record<IconName, number>> = { settings: 1.18, friends: 1.25, switch: 0.68 };
const MIRRORED = new Set<IconName>(['chevron-left', 'chevron-right', 'external', 'send', 'this-way']);
/**
 * Große Icons im Kiez-Look (Daria, 2026-11-05): Darias Symbole ab 18 pt in #EEE0C9 (color.icon.large) statt in Textfarbe.
 * Pfeile, Plus, Minus und Schließen bleiben in Textfarbe, ebenso alle Icons mit eigener Farbe.
 */
const LARGE_MIN = 18;
const GLYPHS = new Set<IconName>(['chevron-left', 'chevron-right', 'external', 'plus', 'minus', 'close', 'check']);
/** Klartext: Glyphen sind eng gezeichnet (13,2 von 24 Einheiten), gleich groß wie vorher in ihrer 24er-Fläche */
const GLYPH_TIGHT = 13.2 / 24;

/** Was `Icon` zeichnet: SVG und Größe im aktiven Look. Auch für `iconEdge`, damit Messung und Bild nie auseinanderlaufen. */
function iconSource(name: IconName, color: string, size?: number): { xml: string; width: number; height: number } {
  // Mono (2026-11-25): Linien-Icons, quadratisch, so hoch wie Darias Icons in derselben Größe. Das Herz ist gefüllt,
  // sobald es in der Herzfarbe erscheint (gefällt mir).
  const line = appLook.isMono ? lineSvgs[name] : undefined;
  if (line) {
    const h = Math.round((size ?? 20) * LINE_SCALE);
    return { xml: line(color, name === 'heart' && color === themeColor.accent.affection), width: h, height: h };
  }
  const icon = iconSvgs[name];
  // Klartext (2026-11-29): Darias Icons als Linie, gleich hoch wie gefüllt. Das Herz bleibt gefüllt, sobald es in der
  // Herzfarbe erscheint (gefällt mir). Icons ohne Linienfassung (Pfeile, Plus, Schließen) bleiben, wie sie sind.
  const drawn = appLook.isKlartext && !(name === 'heart' && color === themeColor.accent.affection) ? klartextSvgs[name] : undefined;
  if (drawn) {
    const h = Math.round((size ?? icon.height) * (name === 'camera' ? CAMERA_SCALE : ICON_SCALE) * (OPTICAL[name] ?? 1) * (GLYPHS.has(name) ? GLYPH_TIGHT : 1));
    const w = (drawn.width / drawn.height) * h;
    // Strich 1,5 pt in jeder Größe: in Einheiten der viewBox umgerechnet.
    // Regel „Icons nie abschneiden“ (Daria, 2026-11-29: „dann sollte daraus eine Regel folgen, wie dont clip und sie
    // sollte konsistent angewendet werden“): Das Icon bringt seinen Rand selbst mit. Rundum ICON_AIR pt Luft liegen
    // innerhalb seines Platzes im Layout, nicht darüber hinaus. So kann keine Zeile, Karte oder Fläche mit
    // `overflow: hidden` die Linie kappen; die Zeile richtet sich nach dem Icon. ICON_AIR deckt den halben Strich und
    // den größten Überstand einer Zeichnung über ihre viewBox (gemessen 2026-11-29: Kamera 1,1 pt).
    const unit = drawn.height / h;
    return { xml: drawn.svg(color, 1.5 * unit, ICON_AIR * unit), width: w + 2 * ICON_AIR, height: h + 2 * ICON_AIR };
  }
  if (color === themeColor.text.primary && !GLYPHS.has(name) && (size ?? icon.height) >= LARGE_MIN) {
    color = themeColor.icon.large;
  }
  const height = Math.round((size ?? icon.height) * (name === 'camera' ? CAMERA_SCALE : ICON_SCALE) * (OPTICAL[name] ?? 1));
  return { xml: icon.svg(color), width: (icon.width / icon.height) * height, height };
}

export const Icon = memo(function Icon({ name, color = themeColor.text.primary, size, flip }: IconProps) {
  useLook();
  const mirror = (MIRRORED.has(name) && isRtl()) !== !!flip;
  const { xml, width, height } = iconSource(name, color, size);
  const svg = <SvgXml xml={xml} width={width} height={height} />;
  // Arabisch und Hebräisch: Pfeile und Senden zeigen in Leserichtung
  if (mirror) return <View style={{ transform: [{ scaleX: -1 }] }}>{svg}</View>;
  return svg;
});

const edges = new Map<string, { left: number; right: number }>();

/**
 * Um so viel rückt ein Knopf mit 44er-Druckfläche über die Kante seiner Spalte, damit die Zeichnung seines Icons an
 * der Kante steht, links und rechts in pt. Es zählt das Icon, nicht seine Druckfläche (UX_UI_Regeln „Knöpfe ohne
 * Hover“), und im Icon die Zeichnung, nicht die Luft auf seiner Zeichenfläche (Maria, 2026-12-28: „rechts nicht
 * aligned“). Gespiegelt (Arabisch, Hebräisch) tauschen links und rechts.
 */
export function iconEdge(name: IconName, size?: number): { left: number; right: number } {
  const key = `${appLook.isMono ? 'm' : appLook.isKlartext ? 'k' : 'd'}:${name}:${size ?? ''}:${isRtl() ? 'r' : 'l'}`;
  const known = edges.get(key);
  if (known) return known;
  const { xml, width } = iconSource(name, themeColor.text.primary, size);
  const air = Math.max(0, (themeSize.touchTarget - width) / 2);
  const span = inkSpan(xml);
  const scale = span ? width / span.vbW : 0;
  const inL = span ? Math.max(0, (span.minX - span.vbX) * scale) : 0;
  const inR = span ? Math.max(0, (span.vbX + span.vbW - span.maxX) * scale) : 0;
  const mirror = MIRRORED.has(name) && isRtl();
  const edge = { left: air + (mirror ? inR : inL), right: air + (mirror ? inL : inR) };
  edges.set(key, edge);
  return edge;
}

export type { IconName };
