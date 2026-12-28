import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet } from 'react-native';
import { Image } from 'expo-image';

import { KATER_AVATAR_YELLOW } from '@kiezcoins/ui/components/icons/katerAvatarSvg';

/**
 * Verlauf für Aufmerksamkeit im Mono-Look (Daria, 2026-11-29: „für andere Elemente, die Aufmerksamkeit auf sich ziehen
 * müssen, komplexe Gradients“). Ein Verlauf für alle: der Grund der Bildmarke (assets/kater/kater-avatar-grund.png)
 * unter atmendem Gelbgrün, wie im Kater-Kreis. Ihn tragen nur der Kater (Kreis und Blase) und die Hauptaktion der
 * Navigation (Etwas posten, Kamera, Plus). Alle anderen Flächen bleiben flach. Regel: Designsystem › Mono.
 * Liegt als Ebene hinter dem Inhalt; der Behälter rundet und schneidet (`overflow: 'hidden'`).
 */
export const FANCY_BACKDROP = require('../../../assets/kater/kater-avatar-grund.png');

export function FancyFill({ pulse }: { pulse?: Animated.Value }) {
  const own = useKaterBreath(!pulse);
  return (
    <>
      <Image source={FANCY_BACKDROP} style={StyleSheet.absoluteFill} contentFit="fill" />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: KATER_AVATAR_YELLOW, opacity: pulse ?? own }]} />
    </>
  );
}

/** Tiefster Punkt eines Atemzugs: Deckkraft des Gelbs */
const BREATH_LOW = 0.35;
const randomBetween = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * Atem des Kater-Kreises: Das Gelb wird langsam und unregelmäßig durchsichtiger, darunter scheint der Verlauf durch.
 * Jeder Atemzug anders lang und anders tief, dazwischen kurze Ruhe. Mit „Bewegung reduzieren“ oder `active` false
 * bleibt das Gelb voll.
 */
export function useKaterBreath(active: boolean): Animated.Value {
  const pulse = useRef(new Animated.Value(1)).current;
  const [still, setStill] = useState<boolean | null>(null);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then(setStill);
  }, []);
  useEffect(() => {
    if (!active || still !== false) return;
    let aus = false;
    let a: Animated.CompositeAnimation | null = null;
    const breathe = () => {
      if (aus) return;
      a = Animated.sequence([
        Animated.timing(pulse, { toValue: randomBetween(BREATH_LOW, 0.65), duration: randomBetween(2400, 4200), easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: randomBetween(2400, 4200), easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.delay(randomBetween(400, 2600)),
      ]);
      a.start(({ finished }) => finished && breathe());
    };
    breathe();
    return () => {
      aus = true;
      a?.stop();
      pulse.setValue(1);
    };
  }, [active, still, pulse]);
  return pulse;
}
