import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { themed, color, space, stroke, text, shapes } from '@kiezcoins/ui/theme/tokens';
import { handShapePath } from './handShape';
import { Icon, type IconName } from './icons/Icon';
import { Text } from './T';
import { dragPan } from '../lib/dragPan';

/**
 * Schwebende Pille unten rechts am Desktop (Daria, 2026-11-29: „eher als schwebende und bewegliche Pille hier unten
 * rechts“): führt zu den Einstellungen der Seite, z. B. Kalender in der Routine, Weiterposten im Feed. An den Punkten
 * links lässt sie sich verschieben, damit sie nichts verdeckt. Tippen auf den Rest öffnet das Ziel.
 */
/**
 * `dock`: in der rechten Spalte am Desktop, links an ihrer Kante und unten auf der Linie von „Etwas posten“ in der
 * Seitenleiste (DesktopNav, `side`: 28 pt Rand unten).
 */
/**
 * Wie viele Pillen gerade unten in der rechten Spalte liegen (`dock`). Eine Konversation dort (`FloatingConversation`)
 * steht dann darüber statt auf ihnen.
 */
let docked = 0;
const dockListeners = new Set<() => void>();
const subscribeDock = (l: () => void) => {
  dockListeners.add(l);
  return () => dockListeners.delete(l);
};
/** Höhe, die eine angedockte Pille unten in der rechten Spalte belegt, samt Rand unten; 0 ohne Pille */
export const usePillDockHeight = () => useSyncExternalStore(subscribeDock, () => (docked > 0 ? PILL_BOTTOM + PILL_HEIGHT : 0), () => 0);
/** Höhe der Pille; die Ablage über der Seitenleiste (`DesktopPill`) rechnet mit demselben Wert */
export const PILL_HEIGHT = 48;
const PILL_BOTTOM = space[24] + space[4];
/** Ab so vielen Punkten Bewegung ist es Ziehen statt Tippen; darunter zittert nur die Hand beim Klicken */
const DRAG_SLOP = 4;

/**
 * `dock`: `true` in der rechten Spalte (siehe oben), `'side'` abgelegt über der Hauptaktion der Seitenleiste
 * (`DesktopPill`, Maria, 2026-12-21); dort bestimmt die Ablage die Lage.
 */
export function FloatingPill({ icon, label, onPress, dock }: { icon: IconName; label: string; onPress: () => void; dock?: boolean | 'side' }) {
  const [hover, setHover] = useState(false);
  return (
    <PillShell label={label} dock={dock} hover={hover}>
      {/* Text und Icon sind ein Knopf: Die ganze Fläche rechts der Punkte öffnet das Ziel, beim Zeigen liegt die ganze
          Pille unter dem Marker (Daria, 2026-11-29: „Icon genauso als Teil des Buttons mit Link“) */}
      <Pressable
        onPress={onPress}
        onHoverIn={() => setHover(true)}
        onHoverOut={() => setHover(false)}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [styles.body, pressed && styles.pressed]}
      >
        {/* Icon zuletzt, wie im Panel links (Daria, 2026-11-29: „Icon vlt zuletzt, auch im Panel links?“) */}
        <Text style={styles.label}>{label}</Text>
        <Icon name={icon} size={14} color={color.text.primary} />
      </Pressable>
    </PillShell>
  );
}

/**
 * Hülle jeder schwebenden Pille: Form aus der Hand, Punkte links, Ziehen an der ganzen Fläche. Den Inhalt rechts der
 * Punkte gibt die Pille selbst (Knopf in `FloatingPill`, Feld in `CodePill`). `hover` füllt die Fläche wie beim Zeigen,
 * `focus` zieht den Rand eines aktiven Felds (2 pt, im hellen Look 3) in der übergebenen Farbe. `width` setzt eine feste
 * Breite, sonst ist die Pille so breit wie ihr Inhalt.
 */
export function PillShell({ label, dock, width, hover, focus, children }: { label: string; dock?: boolean | 'side'; width?: number; hover?: boolean; focus?: string; children: ReactNode }) {
  const pos = useRef(new Animated.ValueXY()).current;
  useEffect(() => {
    if (dock !== true) return;
    docked += 1;
    dockListeners.forEach((l) => l());
    return () => {
      docked -= 1;
      dockListeners.forEach((l) => l());
    };
  }, [dock]);
  const [box, setBox] = useState({ w: 0, h: 0 });
  // Ziehen an der ganzen Pille (Maria Arkadieff, 2026-12-21: „leichter bewegen, eigentlich immer / überall, außer man
  // hat geklickt und sofort losgelassen“). Wer drückt und loslässt, öffnet das Ziel; sobald sich Maus oder Finger um
  // mehr als `DRAG_SLOP` bewegen, übernimmt das Ziehen und das Loslassen öffnet nichts.
  const pan = useRef(
    dragPan({
      onMoveShouldSetPanResponderCapture: (_e, g) => Math.hypot(g.dx, g.dy) > DRAG_SLOP,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => pos.extractOffset(),
      onPanResponderMove: Animated.event([null, { dx: pos.x, dy: pos.y }], { useNativeDriver: false }),
      onPanResponderRelease: () => pos.flattenOffset(),
      onPanResponderTerminate: () => pos.flattenOffset(),
    }),
  ).current;
  const edge = focus ? stroke.focus : shapes.outlined ? stroke.primary : 0;
  return (
    <Animated.View
      style={[styles.wrap, dock === true && styles.dock, dock === 'side' && styles.side, width ? { width } : null, { transform: pos.getTranslateTransform() }]}
      {...pan.panHandlers}
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {box.w ? (
        <Svg width={box.w} height={box.h} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Path d={handShapePath(box.w, box.h, Math.max(edge, stroke.primary) / 2)} fill={hover ? (color.nav.hoverFill ?? color.nav.selectedFill ?? color.bg.screen) : shapes.outlined ? color.bg.screen : shapes.fill} stroke={focus ?? (shapes.outlined ? color.text.primary : undefined)} strokeWidth={edge} />
        </Svg>
      ) : null}
      <View style={styles.grip} accessibilityLabel={label} accessibilityHint="Ziehen verschiebt die Pille">
        <Svg width={10} height={16}>
          {[2, 8].flatMap((x) => [2, 8, 14].map((y) => <Circle key={`${x}${y}`} cx={x} cy={y} r={1.4} fill={color.text.primary} />))}
        </Svg>
      </View>
      {children}
    </Animated.View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { position: 'absolute', right: space[40], bottom: space[32], flexDirection: 'row', alignItems: 'center', height: PILL_HEIGHT, zIndex: 20 },
  // Pille so breit wie ihr Inhalt (Maria Arkadieff, 2026-12-21: „muss Inhalt huggen“): `right` ausdrücklich `auto`.
  // `undefined` hebt das `right` aus `wrap` im Browser nicht auf, dann spannte sich die Pille von links bis rechts.
  dock: { right: 'auto', left: space[24], bottom: PILL_BOTTOM },
  // Abgelegt in `DesktopPill`: Die Ablage bestimmt die Lage
  side: { position: 'relative', right: 'auto', bottom: 'auto', alignSelf: 'flex-start' },
  grip: { height: '100%', justifyContent: 'center', paddingLeft: space[20], paddingRight: space[8], cursor: 'grab' } as object,
  body: { flexDirection: 'row', alignItems: 'center', gap: space[8], height: '100%', paddingRight: space[24] },
  label: { ...text.label, color: color.text.primary },
  pressed: { opacity: 0.6 },
}));
