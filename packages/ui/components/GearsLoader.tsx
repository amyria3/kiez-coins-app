import { useLayoutEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from './T';
import { SvgXml } from 'react-native-svg';

import { themed, color, space, text, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { GEARS_DURATION, GEARS_VIEWBOX, gears } from './icons/gearsSvgs';
import { t } from '@kiezcoins/sprache/texts';

/**
 * Lade-Animation: sechs ineinandergreifende Zahnräder aus Darias Zeichnung (assets/animations/gears-moving.svg,
 * gebaut von scripts/gears-svg.mjs). Jedes Zahnrad dreht sich einzeln um seine Mitte, die Zähne greifen ineinander.
 */
/** Kleine Fassung für Buttons: ein einzelnes Rad (Daria, 22.10.2026) */
export const SMALL_GEARS = [0];

export function GearsLoader({
  size = 96,
  // Große Räder wie die Icons in #EEE0C9 (Daria, 2026-11-05: „falsches Weiß“)
  tint = color.icon.large,
  tints,
  only,
  exit,
  exitDistance = 600,
  exitFloor = 0,
  phase,
}: {
  /** Breite in pt */
  size?: number;
  tint?: string;
  /** Eigene Farbe für einzelne Räder (Index in gearsSvgs → Farbe), die übrigen in `tint` */
  tints?: Record<number, string>;
  /** Nur diese Räder (Indizes in gearsSvgs), zugeschnitten auf ihren Umriss */
  only?: number[];
  /**
   * Start (Daria, 2026-11-16): Läuft von 0 auf 1, fällt jedes Rad erst auf den Boden („runter auf den Boden und dann
   * erst zur Seite“) und rollt dann aus dem Bild, in verschiedene Richtungen: die rechte Hälfte nach rechts, die linke
   * nach links, die äußeren zuerst. Beim Rollen dreht sich jedes so weit, wie es rollt.
   */
  exit?: Animated.Value;
  /** Wie weit sie rollen, in pt */
  exitDistance?: number;
  /** Abstand vom unteren Rand der Räder bis zum Boden (unterer Bildschirmrand), in pt */
  exitFloor?: number;
  /**
   * Stand der Drehung beim Start (0 bis 1 eines Durchlaufs), gelesen in dem Moment, in dem die Drehung beginnt.
   * Der Startbildschirm übernimmt so die Zahnräder aus public/index.html ohne Sprung (Daria, 2026-12-01).
   */
  phase?: () => number;
}) {
  const progress = useRef(new Animated.Value(0)).current;
  // Vor dem ersten Zeichnen, damit schon das erste Bild im übernommenen Stand steht
  useLayoutEffect(() => {
    const loop = Animated.loop(
      Animated.timing(progress, { toValue: 1, duration: GEARS_DURATION, easing: Easing.linear, useNativeDriver: true }),
    );
    const start = Math.min(Math.max(phase?.() ?? 0, 0), 1);
    if (start <= 0) {
      loop.start();
      return () => loop.stop();
    }
    // Erst den angefangenen Durchlauf zu Ende drehen, dann wie gewohnt im Kreis
    progress.setValue(start);
    const rest = Animated.timing(progress, { toValue: 1, duration: (1 - start) * GEARS_DURATION, easing: Easing.linear, useNativeDriver: true });
    rest.start(({ finished }) => {
      if (!finished) return;
      progress.setValue(0);
      loop.start();
    });
    return () => {
      rest.stop();
      loop.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress]);

  const indices = only ?? gears.map((_, i) => i);
  const shown = indices.map((i) => gears[i]);
  const box = only
    ? {
        x: Math.min(...shown.map((g) => g.x)),
        y: Math.min(...shown.map((g) => g.y)),
        width: Math.max(...shown.map((g) => g.x + g.w)) - Math.min(...shown.map((g) => g.x)),
        height: Math.max(...shown.map((g) => g.y + g.h)) - Math.min(...shown.map((g) => g.y)),
      }
    : { x: 0, y: 0, ...GEARS_VIEWBOX };
  const scale = size / box.width;
  return (
    <View
      style={{ width: size, height: box.height * scale }}
      accessibilityRole="progressbar"
      accessibilityLabel={t('Lädt')}
    >
      {shown.map((g, i) => {
        const spin = (
          <Animated.View
            style={{
              width: g.w * scale,
              height: g.h * scale,
              transform: [{ rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${g.turnDeg}deg`] }) }],
            }}
          >
            <SvgXml xml={g.svg(tints?.[indices[i]] ?? tint)} width={g.w * scale} height={g.h * scale} />
          </Animated.View>
        );
        const place = { position: 'absolute' as const, left: (g.x - box.x) * scale, top: (g.y - box.y) * scale };
        if (!exit) return <View key={i} style={place}>{spin}</View>;
        // Richtung nach der Lage des Rads; die äußeren zuerst, je Rad ein eigener Abschnitt des Fortschritts
        const centerX = (g.x + g.w / 2 - box.x) / box.width;
        const dir = centerX >= 0.5 ? 1 : -1;
        const order = [...shown].sort((a, b) => Math.abs(b.x + b.w / 2 - box.x - box.width / 2) - Math.abs(a.x + a.w / 2 - box.x - box.width / 2)).indexOf(g);
        const start = Math.min(order * 0.08, 0.4);
        // Fallen mit Schwerkraft (langsam, dann schneller), kurz aufsetzen, dann rollen
        const fall = (box.height - (g.y + g.h - box.y)) * scale + exitFloor;
        const fallRange = [start, start + 0.12, start + 0.22];
        const range = [start + 0.27, start + 0.6];
        // Ohne Fenstergröße (z. B. verborgener Browser-Tab mit 0 × 0) wäre das NaN und `interpolate` bricht die ganze Seite ab
        const roll = Math.PI * g.w * scale;
        const turns = roll > 0 && Number.isFinite(exitDistance) ? (dir * exitDistance) / roll : 0;
        return (
          <Animated.View
            key={i}
            style={[
              place,
              {
                transform: [
                  { translateY: exit.interpolate({ inputRange: fallRange, outputRange: [0, fall * 0.3, fall], extrapolate: 'clamp' }) },
                  { translateX: exit.interpolate({ inputRange: range, outputRange: [0, dir * exitDistance], extrapolate: 'clamp' }) },
                  { rotate: exit.interpolate({ inputRange: range, outputRange: ['0deg', `${turns * 360}deg`], extrapolate: 'clamp' }) },
                ],
              },
            ]}
          >
            {spin}
          </Animated.View>
        );
      })}
    </View>
  );
}

/** Ganze Fläche mit Zahnrädern in der Mitte, optional mit kurzem Text darunter. */
export function LoadingScreen({ label }: { label?: string }) {
  return (
    <View style={styles.screen}>
      {/* Beim Start deutlich größer (Daria, 22.10.2026) */}
      <GearsLoader size={200} tints={color.icon.startGears} />
      {label ? <Text style={styles.label}>{label}</Text> : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[16], backgroundColor: color.bg.screen, ...groundStyle },
  label: { ...text.caption, color: color.text.secondary },
}));
