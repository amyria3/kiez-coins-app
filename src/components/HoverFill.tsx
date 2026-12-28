import { StyleSheet, View } from 'react-native';

import { color, markerShape, space, themed } from '@kiezcoins/ui/theme/tokens';

/**
 * Die Zeile, in der sie steht, braucht `zIndex: 0`, damit die Fläche hinter allem in der Zeile liegt, auch hinter
 * bloßen SVG-Icons, und doch vor dem Grund der Seite.
 *
 * Ein Hover für alle Links am Desktop (Daria, 02.12.2026: „Allen Links auf Desktop konsistent Hover-Effekt geben, gern
 * einfach sowas wie schwache Highlight in einer bereits existierenden Farbe“): die helle Fläche, die schon die
 * Seitenleiste beim Zeigen trägt (`color.nav.hoverFill`, sonst `color.bg.surface`; Daria, 2026-11-29: „Hover - zwei
 * unterschiedliche Farben. nicht nötig“), in der Form des Markers. Sie steht als erstes Kind in der Zeile und liegt so hinter dem Inhalt. Sie ragt links und
 * rechts um `bleed` über die Zeile hinaus, damit Text nicht an ihrer Kante klebt; das Layout der Zeile ändert sich nicht.
 * Textlinks (`accessibilityRole="link"`) bekommen dieselbe Fläche über `--kc-hover` in public/index.html.
 */
export function HoverFill({ on, bleed = space[8] }: { on: boolean | undefined; bleed?: number }) {
  if (!on) return null;
  return <View pointerEvents="none" style={[styles.fill, { left: -bleed, right: -bleed }]} />;
}

/** Ton des Hovers, auch für `--kc-hover` (look.ts) */
export const hoverTone = () => color.nav.hoverFill ?? color.bg.surface;

const styles = themed(() =>
  StyleSheet.create({
    // Ecken des Markers, ohne seine Neigung: Über eine ganze Zeile gezogen stand die Fläche sonst sichtbar schief.
    // zIndex −1 hinter Icons, die als bloßes SVG ohne Ebene gezeichnet werden; die Zeile setzt dafür `zIndex: 0`.
    fill: {
      position: 'absolute',
      top: 2,
      bottom: 2,
      zIndex: -1,
      backgroundColor: hoverTone(),
      borderTopLeftRadius: markerShape.borderTopLeftRadius,
      borderTopRightRadius: markerShape.borderTopRightRadius,
      borderBottomRightRadius: markerShape.borderBottomRightRadius,
      borderBottomLeftRadius: markerShape.borderBottomLeftRadius,
    },
  }),
);
