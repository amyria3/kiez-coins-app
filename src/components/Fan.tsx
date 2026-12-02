import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { themed, space } from '../theme/tokens';
import { Button } from './Button';

/**
 * Hauptknopf mit verborgenen Knöpfen dahinter (Daria, 02.12.2026: „Primary Button mit der Aktionsbezeichnung, die
 * anderen Buttons verstecken sich dahinter und werden auf Tap ausgefahren“, „Bau bitte dafür ne neue Komponente“).
 * Für wichtige Sätze von Aktionen, zuerst das Teilen der Digitalen Visitenkarte.
 *
 * Zu: nur der gefüllte Hauptknopf mit dem Namen der Handlung und drei Punkten danach (drei Punkte = es gibt mehr an
 * Ort und Stelle). Ein Tipp fährt die übrigen Knöpfe aus: Sie kommen hinter dem Hauptknopf hervor und stellen sich
 * darüber auf, als Spalte zweitrangiger Knöpfe (übereinander, gleiche Breite und Höhe wie der Hauptknopf). Ein zweiter
 * Tipp auf den Hauptknopf fährt sie wieder ein.
 *
 * Anders als `Dropdown` (Auswahl, Liste in der aufgeklappten Pille): Der Fan sind Handlungen als Knöpfe, eher selten
 * (Daria, 02.12.2026: „die Auswahl ist im Grunde ein Drop-down-Menü, Fan ne andere UI-Sache, relativ selten“).
 * Was ein Knopf aufklappt (QR-Code, Formulare), zeigt die Seite selbst; der Fan schließt nur, wenn die Seite
 * `open` auf false setzt.
 */
export type FanItem = { key: string; label: string; onPress: () => void; busy?: boolean };

/** Höhe eines Knopfs und Abstand in der Spalte (Knopfregel: 52 hoch, übereinander) */
const BUTTON_H = 52;
const GAP = space[8];

export function Fan({
  label,
  open,
  onToggle,
  items,
}: {
  /** Name der Handlung, z. B. „Digitale Visitenkarte teilen“; kurz auch eine Rückmeldung wie „Link kopiert“ */
  label: string;
  open: boolean;
  onToggle: () => void;
  /** Von unten nach oben: der erste steht direkt über dem Hauptknopf */
  items: FanItem[];
}) {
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
      {shown
        ? // Oberster zuerst, damit die Spalte von oben nach unten liest; jeder fährt aus der Lage des Hauptknopfs aus
          [...items].reverse().map((item, r) => {
            const k = items.length - 1 - r;
            const distance = (k + 1) * (BUTTON_H + GAP);
            return (
              <Animated.View
                key={item.key}
                pointerEvents={open ? 'auto' : 'none'}
                style={{
                  opacity: progress.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 1] }),
                  transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
                }}
              >
                <Button label={item.label} variant="secondary" busy={item.busy} onPress={item.onPress} />
              </Animated.View>
            );
          })
        : null}
      {/* Zuletzt gezeichnet: liegt über den eingefahrenen Knöpfen */}
      <View style={styles.main}>
        <Button label={label} icon="more" onPress={onToggle} />
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  stack: { gap: GAP },
  main: { zIndex: 1 },
}));
