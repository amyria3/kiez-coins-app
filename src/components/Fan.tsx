import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import { t } from '../data/texts';
import { themed, color, shapes, space, text } from '../theme/tokens';
import { Button } from './Button';
import { HandOutline } from './HandOutline';
import { Icon } from './icons/Icon';
import { Text } from './T';

/**
 * Hauptknopf mit verborgenen Knöpfen dahinter (Daria, 02.12.2026: „Primary Button mit der Aktionsbezeichnung, die
 * anderen Buttons verstecken sich dahinter und werden auf Tap ausgefahren“, „Bau bitte dafür ne neue Komponente“).
 * Für wichtige Sätze von Aktionen, zuerst das Teilen der Digitalen Visitenkarte.
 *
 * Zu: nur der gefüllte Hauptknopf mit dem Namen der Handlung und drei Punkten danach (drei Punkte = es gibt mehr an
 * Ort und Stelle). Ein Tipp fährt die übrigen Knöpfe aus: Sie kommen hinter dem Hauptknopf hervor und stellen sich
 * darüber auf, als Spalte zweitrangiger Knöpfe (übereinander, gleiche Breite und Höhe wie der Hauptknopf). Ein zweiter
 * Tipp auf den Hauptknopf fährt sie wieder ein. Solange sie stehen, ist der Hauptknopf zweitrangig und heißt „Zuklappen“.
 *
 * Anders als `Dropdown` (Auswahl, Liste in der aufgeklappten Pille): Der Fan sind Handlungen als Knöpfe, eher selten
 * (Daria, 02.12.2026: „die Auswahl ist im Grunde ein Drop-down-Menü, Fan ne andere UI-Sache, relativ selten“).
 * Der Fan schließt nur, wenn die Seite `open` auf false setzt.
 *
 * Was ein Knopf aufklappt (QR-Code, Formulare), steht im Fan selbst, nicht in einer anderen Ebene der Seite (Daria,
 * 02.12.2026: „die Option selbst erscheint in einem anderen Layer, das ist doof“): Mit `panel` fahren die übrigen
 * Knöpfe ein, der gewählte wächst über dem Hauptknopf zu einem Kasten mit seiner Aufschrift oben und dem Inhalt
 * darunter, wie die Liste im `Dropdown` in ihrer Pille steht. Das X oben rechts schließt ihn, der Hauptknopf
 * darunter fächert die Knöpfe wieder auf. Die Seite stellt den Fan dann nicht mehr fest über ihren Inhalt, sondern fügt ihn in den Inhalt ein
 * (Daria, 02.12.2026: „ursprünglich überlagert der Button den Screen, fügt sich dann aber auf Tap ein“): Die Seite
 * scrollt wie gewohnt, auch mit Tastatur, und nichts liegt über dem Kasten.
 */
export type FanPanel = { key: string; label: string; content: ReactNode; onClose: () => void };
export type FanItem = { key: string; label: string; onPress: () => void; busy?: boolean };

/** Höhe eines Knopfs und Abstand in der Spalte (Knopfregel: 52 hoch, übereinander) */
const BUTTON_H = 52;
const GAP = space[8];

export function Fan({
  label,
  open,
  onToggle,
  items,
  panel,
  height = BUTTON_H,
}: {
  /** Name der Handlung, z. B. „Digitale Visitenkarte teilen“; kurz auch eine Rückmeldung wie „Link kopiert“ */
  label: string;
  open: boolean;
  onToggle: () => void;
  /** Von unten nach oben: der erste steht direkt über dem Hauptknopf */
  items: FanItem[];
  /** Aufgeklappte Option, im Fan über dem Hauptknopf */
  panel?: FanPanel | null;
  /**
   * Höhe aller Knöpfe des Fans. Direkt über der unteren Leiste so hoch wie die Leiste (`TAB_BAR_HEIGHT`), dazu so
   * breit wie sie (Daria, 02.12.2026: „Button und Menu gleich hoch und gleich breit“). Sonst 52 nach der Knopfregel.
   */
  height?: number;
}) {
  const size = height === BUTTON_H ? undefined : { minHeight: height };
  const progress = useRef(new Animated.Value(open ? 1 : 0)).current;
  // Knöpfe bleiben stehen, bis sie ganz eingefahren sind
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (open) setShown(true);
    const run = Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: open ? 260 : 200,
      easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    run.start(({ finished }) => finished && !open && setShown(false));
    return () => run.stop();
  }, [open, progress]);

  return (
    <View style={styles.stack} pointerEvents="box-none">
      {panel ? <FanBox key={panel.key} panel={panel} /> : null}
      {shown && !panel
        ? // Oberster zuerst, damit die Spalte von oben nach unten liest; jeder fährt aus der Lage des Hauptknopfs aus
          [...items].reverse().map((item, r) => {
            const k = items.length - 1 - r;
            const distance = (k + 1) * (height + GAP);
            return (
              <Animated.View
                key={item.key}
                pointerEvents={open ? 'auto' : 'none'}
                style={{
                  opacity: progress.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 1] }),
                  transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
                }}
              >
                <Button label={item.label} variant="secondary" busy={item.busy} onPress={item.onPress} style={size} />
              </Animated.View>
            );
          })
        : null}
      {/* Zuletzt gezeichnet: liegt über den eingefahrenen Knöpfen */}
      {/* Aufgefächert wird der Hauptknopf zweitrangig und heißt „Zuklappen“ mit Pfeil nach unten, wohin die Knöpfe
          einfahren (Daria, 02.12.2026: „sonst könnte es sein, dass eine Person zum zweiten Mal drauf drückt“). Zu und mit
          aufgeklapptem Kasten trägt er den Namen der Handlung. */}
      <View style={styles.main}>
        {open && !panel ? (
          <Button label={t('Zuklappen')} variant="secondary" icon="chevron-right" iconDown expanded onPress={onToggle} style={size} />
        ) : (
          <Button label={label} icon="more" expanded={false} onPress={onToggle} style={size} />
        )}
      </View>
    </View>
  );
}

/**
 * Der gewählte Knopf als Kasten: dieselbe Form und Kontur wie ein zweitrangiger Knopf, nach oben zum Kasten
 * gestreckt (`HandOutline` mit `pillHeight`: oben die Ecken der Pille, um die Aufschrift). Oben die Aufschrift des
 * Knopfs und das X, darunter der Inhalt.
 */
function FanBox({ panel }: { panel: FanPanel }) {
  const appear = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const run = Animated.timing(appear, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [appear]);
  return (
    <Animated.View
      style={[
        styles.box,
        { opacity: appear, transform: [{ translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [BUTTON_H, 0] }) }] },
      ]}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {/* Kontur wie ein zweitrangiger Knopf, Grund der Seite darin, damit sie nicht durchscheint. Bei Nacht stehen
            Knöpfe als Fläche, Felder aber auch: Auf einer Fläche verschwänden sie. Dort deshalb die Fläche als Kontur. */}
        <HandOutline line={shapes.outlined ? color.accent.outline : shapes.fill} fill={color.bg.screen} width={BOX_LINE} pillHeight={BUTTON_H} />
      </View>
      {/* Aufschrift als Überschrift des Kastens; das X oben rechts schließt ihn (Daria, 02.12.2026: „gib bitte dem
          Kasten mit Optionen trotzdem ein X zum Schließen“). Beidseits gleich eingerückt, damit die Aufschrift mittig
          bleibt. */}
      <View style={styles.head}>
        <Text style={styles.headText} numberOfLines={2} accessibilityRole="header">
          {panel.label}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Schließen')}
          hitSlop={8}
          onPress={panel.onClose}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
        >
          <Icon name="close" size={18} color={color.accent.outline} />
        </Pressable>
      </View>
      <View style={styles.content}>{panel.content}</View>
    </Animated.View>
  );
}

/** Fläche des X oben rechts im Kasten, mit hitSlop 44 tippbar */
const CLOSE = 28;

/** Kontur wie die Knöpfe (Button.tsx, SHAPE_LINE) */
const BOX_LINE = 1.5;

const styles = themed(() => StyleSheet.create({
  stack: { gap: GAP },
  main: { zIndex: 1 },
  box: { minHeight: BUTTON_H },
  // Aufschrift wie im Knopf: gleiche Höhe, Schrift und Farbe, mittig
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[8],
    minHeight: BUTTON_H,
    // Platz für das X auf beiden Seiten, die Aufschrift bleibt mittig
    paddingHorizontal: space[16] + CLOSE + space[8],
    // Lange Aufschriften brechen um, dann mit Luft zur Kante wie im Knopf (paddingVertical dort ebenso 12)
    paddingVertical: space[12],
  },
  close: { position: 'absolute', right: space[16], top: (BUTTON_H - CLOSE) / 2, width: CLOSE, height: CLOSE, alignItems: 'center', justifyContent: 'center' },
  headText: { ...text.buttonLightOnDark, color: color.accent.outline, textAlign: 'center', flexShrink: 1 },
  content: { gap: space[16], paddingHorizontal: space[16], paddingBottom: space[24] },
  pressed: { opacity: 0.7 },
}));
