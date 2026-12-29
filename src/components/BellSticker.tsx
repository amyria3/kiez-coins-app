import { CONVERSATION_STICKER_SIZE } from '@kiezcoins/ui/components/FloatingConversation';
import { memo, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { iconSvgs } from '@kiezcoins/ui/components/icons/svgs';
import { useIntroDone } from '../lib/intro';
import { appLook, useLook } from '@kiezcoins/ui/theme/look';
import { themed } from '@kiezcoins/ui/theme/tokens';

/**
 * Glocken-Sticker für die Einladung zu den Benachrichtigungen (Maria, 2026-12-22: „eine kleine Animation, vielleicht
 * eine von den Animationen, die wir auf kiezcoins.de nutzen. Sticker, vielleicht so ’n Sticker mit ’ner Glocke“).
 *
 * Bauart wie die Sticker auf kiezcoins.de (`scripts/site/appstore-meldung.mjs`, `KcSticker`): gezackte Fläche mit
 * kleinen Handfehlern, Tintenrand 2,2, Druckschatten 4/4 und Papierrand. Farbe aus der Palette der Webseite (Lila),
 * im Mono-Look Papier. Ablauf wie dort: Der Sticker pappt auf (groß und durchsichtig → aufgeklebt), dann läutet die
 * Glocke: Sie schwingt um ihren Griff aus, zwei Schallstriche blitzen auf. Danach noch zweimal im Abstand von einigen
 * Sekunden, dann Ruhe (Konzept Katerlaute, 2026-12-21: selten = bedeutsam). Antippen läutet noch einmal.
 * Bei „Bewegung reduzieren“ liegt der Sticker still.
 */

/** Kantenlänge in px, wie `--s` der Sticker auf der Webseite */
export const BELL_STICKER_SIZE = CONVERSATION_STICKER_SIZE;

const INK = '#0D0E19';
const PAPER = '#FCFBF8';
/** Lila aus der Sticker-Palette der Webseite */
const LILA = '#BBBCFF';

/** Zacken wie `zacken(11, 0.68, 1.22)` auf der Webseite, mit fester Saat, damit der Sticker immer gleich aussieht */
const STAR_PATH = (() => {
  let seed = 20261222;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const between = (a: number, b: number) => a + (b - a) * rnd();
  const n = 11;
  const inner = 0.7;
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const w = (i / (n * 2)) * Math.PI * 2 + between(-0.06, 0.06);
    const r = i % 2 ? inner * between(0.92, 1.06) : between(0.86, 1);
    d += `${i ? 'L' : 'M'}${(Math.cos(w) * 46 * r).toFixed(1)} ${(Math.sin(w) * 46 * r).toFixed(1)}`;
  }
  return `${d}Z`;
})();

const stickerXml = (fill: string) =>
  `<svg viewBox="-62 -62 124 124" xmlns="http://www.w3.org/2000/svg">` +
  `<g fill="${PAPER}" stroke="${PAPER}" stroke-width="12" stroke-linejoin="round"><path d="${STAR_PATH}"/><path d="${STAR_PATH}" transform="translate(4 4)"/></g>` +
  `<path d="${STAR_PATH}" transform="translate(4 4)" fill="${INK}"/>` +
  `<path d="${STAR_PATH}" fill="${fill}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>` +
  `</svg>`;

/** Zwei kurze Schallstriche links und rechts der Glocke */
const RING_XML =
  `<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg"><g fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round">` +
  `<path d="M7 13C4.6 17 4.4 22 6.6 26.4"/><path d="M53 13C55.4 17 55.6 22 53.4 26.4"/></g></svg>`;

const BELL = Math.round(BELL_STICKER_SIZE * 0.42);
const native = Platform.OS !== 'web';

/** Ausschwingen um den Griff: von stark zu schwach */
const SWING = [0, 18, -15, 10, -6, 3, 0];

function BellStickerInner({ onPress }: { onPress?: () => void }) {
  useLook();
  const stick = useRef(new Animated.Value(0)).current;
  const swing = useRef(new Animated.Value(0)).current;
  const [still, setStill] = useState(false);
  // Erst, wenn der Startbildschirm weg ist, sonst pappt und läutet alles unsichtbar dahinter
  const introDone = useIntroDone();

  const ring = () => {
    swing.setValue(0);
    Animated.timing(swing, {
      toValue: SWING.length - 1,
      duration: 1100,
      easing: Easing.linear,
      useNativeDriver: native,
    }).start();
  };

  useEffect(() => {
    if (!introDone) return;
    let active = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (!active) return;
        if (reduce) {
          setStill(true);
          stick.setValue(1);
          return;
        }
        // Aufpappen, sobald die Konversation steht, dann dreimal läuten
        Animated.timing(stick, {
          toValue: 1,
          duration: 420,
          delay: 350,
          easing: Easing.bezier(0.3, 0.7, 0.4, 1),
          useNativeDriver: native,
        }).start();
        [900, 4600, 9200].forEach((at) => timers.push(setTimeout(() => active && ring(), at)));
      });
    return () => {
      active = false;
      timers.forEach(clearTimeout);
    };
    // Einmal, sobald er zu sehen ist
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introDone]);

  const steps = SWING.map((_, i) => i);
  const bellTurn = swing.interpolate({ inputRange: steps, outputRange: SWING.map((d) => `${d}deg`) });
  // Schallstriche nur, solange sie kräftig schwingt
  const ringOpacity = swing.interpolate({ inputRange: [0, 0.6, 2.5, 3.5, 6], outputRange: [0, 1, 1, 0, 0] });
  const scale = stick.interpolate({ inputRange: [0, 1], outputRange: [1.7, 1] });
  const turn = stick.interpolate({ inputRange: [0, 1], outputRange: ['-22deg', '-8deg'] });
  const opacity = stick.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] });

  const fill = appLook.isMono ? PAPER : LILA;
  return (
    <Pressable
      onPress={() => {
        if (!still) ring();
        onPress?.();
      }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.hit}
    >
      <Animated.View style={[styles.sticker, { opacity, transform: [{ rotate: turn }, { scale }] }]}>
        <SvgXml xml={stickerXml(fill)} width={BELL_STICKER_SIZE} height={BELL_STICKER_SIZE} />
        <Animated.View style={[styles.rings, { opacity: ringOpacity }]} pointerEvents="none">
          <SvgXml xml={RING_XML} width={BELL * 1.7} height={(BELL * 1.7 * 40) / 60} />
        </Animated.View>
        <Animated.View style={[styles.bell, { transform: [{ rotate: bellTurn }] }]} pointerEvents="none">
          <SvgXml xml={iconSvgs.bell.svg(INK)} width={BELL} height={(BELL * 35) / 34} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

export const BellSticker = memo(BellStickerInner);

const styles = themed(() => StyleSheet.create({
  hit: { width: BELL_STICKER_SIZE, height: BELL_STICKER_SIZE },
  sticker: { width: BELL_STICKER_SIZE, height: BELL_STICKER_SIZE },
  // Mitte des Zackens liegt bei 62/124 der Fläche; die Glocke sitzt leicht darüber, weil der Klöppel unten Platz braucht
  bell: {
    position: 'absolute',
    left: (BELL_STICKER_SIZE - BELL) / 2,
    top: (BELL_STICKER_SIZE - BELL) / 2 - 2,
    width: BELL,
    height: (BELL * 35) / 34,
    // Schwingt um den Griff oben
    transformOrigin: [BELL / 2, 1, 0],
  },
  rings: {
    position: 'absolute',
    left: (BELL_STICKER_SIZE - BELL * 1.7) / 2,
    top: (BELL_STICKER_SIZE - (BELL * 1.7 * 40) / 60) / 2 - 3,
  },
}));
