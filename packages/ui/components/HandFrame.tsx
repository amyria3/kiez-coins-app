import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { themed, color, shapes, stroke as strokeWidth } from '@kiezcoins/ui/theme/tokens';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Karte als gezeichnetes Rechteck in derselben Hand wie die Knöpfe (Daria, 2026-11-29: „Möglich, Rechtecke ähnlich zu
 * bauen, wie die Buttons?“). Ecken ungleich rund, Kanten leicht gebogen. Radien und Biegung sind feste Punkte, die Form
 * verzerrt deshalb bei keiner Größe. Drei Fassungen wechseln sich ab (`seed`), damit nebeneinander keine zwei gleich sind.
 */
export function handRectPath(width: number, height: number, seed = 0, inset = 0.75, tail = false, corner = 1): string {
  const i = inset;
  const w = width - 2 * i;
  const h = height - 2 * i;
  const k = ((seed % 3) + 3) % 3;
  const [a, c, e, f] = [
    [8, 13, 6, 11],
    [12, 6, 13, 8],
    [6, 12, 9, 7],
  ][k].map((r) => r * corner);
  // Sprechblase: unten links fast spitz, der Zipfel zeigt zum Avatar (Daria, 2026-11-29: „vlt Blase als Linie“)
  const f2 = tail ? 1.5 : f;
  const b = [
    [1.4, -1, 1.2, -0.9],
    [-1, 1.2, -0.9, 1.4],
    [1.1, 0.9, -1.3, -1],
  ][k];
  const P = (x: number, y: number) => `${(x + i).toFixed(2)} ${(y + i).toFixed(2)}`;
  return (
    `M${P(a, 0.3)}C${P(w * 0.35, b[0])} ${P(w * 0.65, -b[0] * 0.4)} ${P(w - c, 0)}C${P(w - c * 0.4, -0.1)} ${P(w + 0.2, c * 0.45)} ${P(w, c)}` +
    `C${P(w + b[1], h * 0.35)} ${P(w - b[1] * 0.5, h * 0.7)} ${P(w - 0.2, h - e)}C${P(w - 0.1, h - e * 0.35)} ${P(w - e * 0.5, h + 0.2)} ${P(w - e, h)}` +
    `C${P(w * 0.6, h + b[2])} ${P(w * 0.3, h - b[2] * 0.5)} ${P(f2, h - 0.3)}C${P(f2 * 0.4, h - 0.2)} ${P(-0.2, h - f2 * 0.5)} ${P(0, h - f2)}` +
    `C${P(b[3], h * 0.6)} ${P(-b[3] * 0.5, h * 0.3)} ${P(0.2, a)}C${P(0.1, a * 0.4)} ${P(a * 0.45, 0.2)} ${P(a, 0.3)}Z`
  );
}

/**
 * Rand um die Zeichnung: Die Kanten biegen sich bis gut 1 Punkt über den Kasten hinaus, dazu die halbe Linie. Ein Svg
 * schneidet ab, was über seine Fläche ragt; ohne diesen Rand fehlte der Blase am iPhone eine Seite (Maria, 2026-12-29:
 * „Overflow Hidden bitte nur dort, wo auch gescrollt werden muss.“). Die Zeichnung behält Lage und Größe.
 */
const BLEED = 3;

/** Strich und Lücke des gestrichelten Rahmens */
const DASH = [6, 5];

/** Liegt als erstes Kind in der Karte und füllt sie ganz aus. Die Karte selbst bleibt ohne Fläche und ohne Rand. */
export const HandFrame = memo(function HandFrame({
  fill,
  line,
  seed = 0,
  tail = false,
  dashed = false,
  edge = false,
  width,
  corner = 1,
}: {
  fill: string;
  line: string;
  seed?: number;
  /** Als Sprechblase mit spitzer Ecke unten links, mit `'right'` unten rechts (eigene Nachricht) */
  tail?: boolean | 'right';
  /** Gestrichelt: noch offen, z. B. ein Abzeichen, das noch nicht gewonnen ist (Daria, 2026-11-29: „Gestrichelte Linie passt“) */
  dashed?: boolean;
  /** Karte: als Fläche mit der Kante aus `shapes.cardEdge`, wo der Look eine hat */
  edge?: boolean;
  /**
   * Eigene Strichstärke: Die Linie steht dann in jedem Look, auch bei Nacht, z. B. auf farbigen Karten im Stapel der
   * Abzeichen (Daria, 2026-12-02: vordere Karte durchgängig, hintere sehr dünn wie die Leiste)
   */
  width?: number;
  /** Rundung der Ecken, 1 wie gezeichnet, kleiner schärfer */
  corner?: number;
}) {
  useLook();
  const [box, setBox] = useState({ w: 0, h: 0 });
  // Bei Nacht als Fläche ohne Linie (`shapes`); was im Ton des Grunds läge, hebt sich eine Stufe heller ab
  const area = !shapes.outlined && !dashed && width === undefined;
  const paint = area && fill === color.bg.screen ? shapes.fill : fill;
  const cardEdge = area && edge ? shapes.cardEdge : undefined;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBox((b) => (b.w === width && b.h === height ? b : { w: width, h: height }));
      }}
    >
      {box.w ? (
        <Svg width={box.w + 2 * BLEED} height={box.h + 2 * BLEED} style={[styles.bleed, tail === 'right' && styles.mirror]}>
          <G transform={`translate(${BLEED} ${BLEED})`}>
          <Path d={handRectPath(box.w, box.h, seed, 0.75, !!tail, corner)} fill={paint} stroke={cardEdge ? cardEdge.color : area ? undefined : line} strokeWidth={cardEdge ? cardEdge.width : area ? 0 : (width ?? strokeWidth.primary)} strokeDasharray={cardEdge ? cardEdge.dash : dashed ? DASH : undefined} strokeLinecap={dashed || cardEdge ? 'round' : undefined} />
          </G>
        </Svg>
      ) : null}
    </View>
  );
});

const styles = themed(() =>
  StyleSheet.create({
    bleed: { position: 'absolute', left: -BLEED, top: -BLEED },
    mirror: { transform: [{ scaleX: -1 }] },
  }),
);
