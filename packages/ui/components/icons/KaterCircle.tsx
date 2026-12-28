import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { themed } from '@kiezcoins/ui/theme/tokens';
import { KATER_RING_FILL, KATER_RING_INSET, KATER_RING_SCALE, katerAvatarSvg, katerHeartsSvg, katerRingOnlySvg } from './katerAvatarSvg';

/**
 * Kater im Kreis: Darias Kater-Avatar (2026-11-11), lila Kater mit grünen Herzen in der Brille.
 * In jedem Look und an jeder Stelle gleich (Maria, 2026-12-20: „Schwarzer Rand und mit diesem Hintergrund ÜBERALL in
 * diesem Look“): Fläche KATER_RING_FILL, dicker Ring in Tinte wie `bildmarke-ring-dick`, der Kater darin etwas kleiner.
 * Er fährt beim Erscheinen sanft von unten in den Kreis herein. Die Herzen in der Brille sind fast immer drin und
 * gehen in unregelmäßigen Abständen kurz aus (Maria, 2026-12-21: „Überall herzchen. Wenn möglich blinken sie
 * unregelmäßig im Zweifelsfall Herzen drin“; vorher 2026-11-11 „Herzen nicht ständig zeigen“).
 * Mit „Bewegung reduzieren“ sitzt der Kater still und die Herzen bleiben sichtbar.
 * Still als ein Bild, z. B. auf der Digitalen Visitenkarte: `katerRingSvg`.
 */
/** Zufallszahl zwischen a und b */
const randomBetween = (a: number, b: number) => a + Math.random() * (b - a);
const CIRCLE_SIZE = 64;
/** Kater im Ring: Größe und Versatz nach unten, damit die Ohren im Ring bleiben */
const RING_SHIFT = (1 - KATER_RING_SCALE) / 2;

/** `bg`: feste Farbe statt der Fläche im Ring. `glass`: Farbe der Brille, z. B. der Grund der Seite. */
export function KaterCircle({ size = CIRCLE_SIZE, bg, glass }: { size?: number; bg?: string; glass?: string } = {}) {
  const [still, setStill] = useState<boolean | null>(null);
  const slideIn = useRef(new Animated.Value(0)).current;
  const hearts = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then(setStill);
  }, []);
  // Von unten herein
  useEffect(() => {
    if (still === null) return;
    if (still) {
      slideIn.setValue(1);
      return;
    }
    const a = Animated.timing(slideIn, { toValue: 1, duration: 750, delay: 120, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [still, slideIn]);
  // Herzen: meist drin, gehen in unregelmäßigen Abständen kurz aus, manchmal zweimal hintereinander wie ein Blinzeln
  useEffect(() => {
    if (still === null) return;
    if (still) {
      hearts.setValue(1);
      return;
    }
    let aus = false;
    let a: Animated.CompositeAnimation | null = null;
    const blink = () => {
      if (aus) return;
      const off = () => [
        Animated.timing(hearts, { toValue: 0, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.delay(randomBetween(120, 600)),
        Animated.timing(hearts, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ];
      a = Animated.sequence([
        Animated.delay(randomBetween(1800, 8000)),
        ...off(),
        ...(Math.random() < 0.3 ? [Animated.delay(randomBetween(150, 400)), ...off()] : []),
      ]);
      a.start(({ finished }) => finished && blink());
    };
    blink();
    return () => {
      aus = true;
      a?.stop();
    };
  }, [still, hearts]);
  const inset = size * KATER_RING_INSET;
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {/* Fläche und Kater enden in der Mitte des Rings, nicht an seiner Außenkante: Sonst schimmert die Fläche beim
          Kantenglätten als feiner gelber Saum außen um den Ring (Maria, 2026-12-21: „woher kommt der Rand da?“) */}
      <View style={[styles.circle, { top: inset, left: inset, right: inset, bottom: inset, borderRadius: size / 2 - inset, backgroundColor: bg ?? KATER_RING_FILL }]}>
      <Animated.View
        style={{
          position: 'absolute',
          top: -inset,
          left: -inset,
          opacity: still === null ? 0 : 1,
          transform: [{ translateY: slideIn.interpolate({ inputRange: [0, 1], outputRange: [size, 0] }) }],
        }}
      >
        {/* Im Ring etwas kleiner und unten bündig: Die Ohren bleiben ganz, der Ring schneidet sie nicht an (2026-11-29) */}
        <View style={{ transform: [{ translateY: size * RING_SHIFT }, { scale: KATER_RING_SCALE }] }}>
          <SvgXml xml={katerAvatarSvg({ hearts: false, glass })} width={size} height={size} />
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: hearts }]}>
            <SvgXml xml={katerHeartsSvg()} width={size} height={size} />
          </Animated.View>
        </View>
      </Animated.View>
      </View>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <SvgXml xml={katerRingOnlySvg()} width={size} height={size} />
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  circle: { position: 'absolute', overflow: 'hidden' },
}));
