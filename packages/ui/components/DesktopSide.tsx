import type { ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { Button, HandShape } from '@kiezcoins/ui/components/Button';
import { DESKTOP_RAIL_ITEM, DESKTOP_RAIL_WIDTH } from '@kiezcoins/ui/components/DesktopFrame';
import { GRID } from '@kiezcoins/ui/components/desktopColumns';
import { Icon, iconEdge } from '@kiezcoins/ui/components/icons/Icon';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';
import { useRailMotion } from '@kiezcoins/ui/lib/sideRail';
import { appLook } from '@kiezcoins/ui/theme/look';
import { DESKTOP_SIDE_WIDTH } from '@kiezcoins/ui/theme/layout';
import { color, size, space, themed } from '@kiezcoins/ui/theme/tokens';

export { useRailChoice } from '@kiezcoins/ui/lib/sideRail';

/**
 * Layout-Vorlage „Einfahrbare Seitenleiste“ (Maria, 2026-12-29: „Ich will das einfahren können und ausfahren können“;
 * „entweder wir nutzen bestehende Layout-Vorlagen oder wir erstellen eine neue Layout-Vorlage“). Linke Spalte am Desktop
 * mit den Maßen des Desktop-Rasters (`DesktopFrame`):
 * - offen `DESKTOP_SIDE_WIDTH` (336), Ränder 48 links wie rechts; oben der Name der App mit x als Gruppe auf der
 *   Mittelachse, darunter die Hauptaktion zwischen den Rändern, darunter der Inhalt der App;
 * - eingefahren die Icon-Leiste `DESKTOP_RAIL_WIDTH` (96), Einträge `DESKTOP_RAIL_ITEM` (48) mittig: nur das Zeichen
 *   zum Ausfahren und die Hauptaktion als Plus (Maria: „hier nichts zeigen außer dem Plus“).
 * Ein- und Ausfahren gleitet (`useRailMotion`), mit „Bewegung reduzieren“ springt es. Die Wahl merkt `useRailChoice`.
 */

/** Zeichen zum Ausfahren und x zum Einfahren, als Paar ausgewogen (Blatt icons-kiez/2026-12-29_seitenleiste) */
const SIDEBAR_SIZE = 16;
const CLOSE_SIZE = 24;
/** Luft zwischen Namen und x (Maria, 2026-12-29: „Padding deutlich kleiner“, dann „mehr gap“) */
const CLOSE_AIR = space[24];
/** Ränder der offenen Spalte, gespiegelt (Maria, 2026-12-29: „die linke Spalte ist überhaupt nicht zentriert“) */
export const DESKTOP_SIDE_PAD = GRID;
/**
 * Plus der Icon-Leiste: glatte Looks rund (so breit wie hoch), Kiez-Look in der kürzesten handgezeichneten Form, deren
 * Enden sich noch nicht berühren. Höhe wie ein Eintrag der Icon-Leiste.
 */
const railButton = () => (appLook.handDrawn ? 68 : DESKTOP_RAIL_ITEM);

export function DesktopSide({
  railed,
  ready = true,
  onRail,
  brand,
  barHeight,
  top,
  action,
  railLabels,
  onActionMid,
  children,
}: {
  /** Eingefahren (gewählt oder, weil der Platz fehlt, erzwungen) */
  railed: boolean;
  /** Gemerkter Stand gelesen (`useRailChoice`); vorher ohne Übergang */
  ready?: boolean;
  onRail: (next: boolean) => void;
  /** Name der App, offen in der Kopfzeile */
  brand: ReactNode;
  /** Höhe der Kopfleiste der Seite: Name und Zeichen stehen auf ihrer Mittellinie */
  barHeight?: number;
  /** Abstand oben bis zur Kopfzeile (Zeile 1) */
  top: number;
  /** Hauptaktion: offen als Knopf, eingefahren als Plus */
  action: { label: string; onPress: () => void };
  /** Vorlesetexte für Ein- und Ausfahren */
  railLabels: { open: string; close: string };
  /** Mitte der Hauptaktion, von oben gemessen: Eine zweite Kopfzeile rechts stellt sich auf diese Linie */
  onActionMid?: (y: number) => void;
  /** Inhalt der offenen Spalte */
  children: ReactNode;
}) {
  const motion = useRailMotion(railed, DESKTOP_SIDE_WIDTH, DESKTOP_RAIL_WIDTH, ready);
  const rail = motion.showRail;
  return (
    <Animated.View style={[styles.side, { width: motion.width }]}>
      <Animated.View style={[styles.fade, { opacity: motion.fade }]}>
        <ScrollView style={rail ? undefined : styles.scroll} contentContainerStyle={[rail ? styles.railContent : styles.content, { paddingTop: top }]}>
          {/* Kopfzeile auf der Mittellinie der Kopfleiste rechts, die Hauptaktion auf Zeile 2 */}
          <View style={[styles.head, barHeight ? { height: barHeight } : null]}>
            {rail ? (
              <IconButton icon="sidebar" iconSize={SIDEBAR_SIZE} accessibilityLabel={t(railLabels.open)} onPress={() => onRail(false)} />
            ) : (
              <>
                {brand}
                <IconButton style={styles.close} icon="close" iconSize={CLOSE_SIZE} accessibilityLabel={t(railLabels.close)} onPress={() => onRail(true)} />
              </>
            )}
          </View>
          <View style={styles.action} onLayout={onActionMid ? (e) => onActionMid(Math.round(e.nativeEvent.layout.y + e.nativeEvent.layout.height / 2)) : undefined}>{rail ? <RailAction {...action} /> : <Button label={action.label} icon="plus" onPress={action.onPress} />}</View>
          {rail ? null : children}
        </ScrollView>
      </Animated.View>
    </Animated.View>
  );
}

/** Hauptaktion in der Icon-Leiste: dieselbe Form und Farbe, nur das Plus */
function RailAction({ label, onPress }: { label: string; onPress: () => void }) {
  const w = railButton();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t(label)} onPress={onPress} style={({ pressed }) => [styles.railAction, { width: w }, pressed && { opacity: 0.6 }]}>
      <HandShape w={w} h={DESKTOP_RAIL_ITEM} fill={color.accent.primary} line={color.accent.primaryLine} />
      {/* In einer eigenen Fläche, sonst liegt die absolut gesetzte Form im Browser über dem Plus */}
      <View>
        <Icon name="plus" size={22} color={color.text.onAccent} />
      </View>
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    // Trennlinie 1 Punkt wie im Entwurf; die Breite gleitet (useRailMotion), der Inhalt wird beim Einfahren beschnitten
    side: { flexGrow: 0, overflow: 'hidden', borderRightWidth: 1, borderRightColor: color.line.hairline },
    fade: { flex: 1 },
    // Offen fest breit, damit der Inhalt beim Gleiten stehen bleibt und nur aufgedeckt oder zugedeckt wird
    scroll: { width: DESKTOP_SIDE_WIDTH, flexGrow: 0 },
    content: { paddingLeft: DESKTOP_SIDE_PAD, paddingRight: DESKTOP_SIDE_PAD, paddingBottom: space[32], gap: space[32] },
    railContent: { alignItems: 'center', paddingBottom: space[32], gap: space[32] },
    // Name und x als Gruppe auf der Mittelachse der Spalte (Maria, 2026-12-29: „flex-row mit Appnamen und x steht nicht
    // zentriert“); gemessen wird die Zeichnung des x, seine Tippfläche ragt rechts hinaus (close)
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
    close: { marginLeft: CLOSE_AIR - iconEdge('close', CLOSE_SIZE).left, marginRight: -iconEdge('close', CLOSE_SIZE).right },
    // Hauptaktion auf Zeile 2 (48 unter der Kopfzeile), offen zwischen den Rändern wie die Zeilen darunter
    action: { alignItems: 'stretch', marginTop: GRID - space[32] },
    // Plus auf derselben Mittellinie wie der offene Knopf (52 hoch): halber Unterschied oben
    railAction: { alignSelf: 'center', marginTop: (size.control - DESKTOP_RAIL_ITEM) / 2, height: DESKTOP_RAIL_ITEM, alignItems: 'center', justifyContent: 'center' },
  }),
);
