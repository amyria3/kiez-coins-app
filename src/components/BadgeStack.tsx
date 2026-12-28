import { useContext, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import type { BadgeKind } from '../data/badges';
import { appLook } from '@kiezcoins/ui/theme/look';
import { themed, color, space, stroke, text, withAlpha } from '@kiezcoins/ui/theme/tokens';
import { BadgeCardScene } from './BadgeCardScene';
import { HandFrame } from '@kiezcoins/ui/components/HandFrame';
import { SCENE_FRAME } from './BadgeScene';
import { ProgressBar } from './ProgressCard';
import { DayStack } from './routine/stack';
import { stackStyles } from './routine/styles';
import { CardVeil, StackHead } from './routine/shared';
import { useReduceMotion } from '@kiezcoins/ui/lib/reduceMotion';
import { Text } from '@kiezcoins/ui/components/T';

/**
 * Offene Abzeichen als Stapel (Daria, 2026-12-02): „Meine Animation kommt auf leicht getönte Karten (mit Erklärung unten
 * was man tun müsste und mit dem Progress-bar). Sie liegen übereinander und kommen auf Tipp nach oben (wie im Kalender
 * Stapel).“ Der Stapel ist derselbe wie im Kalender (`DayStack`): zugeklappt schauen die hinteren Karten unten hervor,
 * Tippen auf eine hintere fächert auf, aufgefächert holt Tippen sie nach vorn, seitlich wischen blättert. Tippen auf die
 * vordere öffnet das Abzeichen.
 * Aufbau einer Karte in Lesereihenfolge: Name (aufgefächert schaut er heraus wie Zeit und Titel im Kalender), Bild,
 * was zu tun ist, wie weit. Das runde Icon entfällt.
 */
export type BadgeStackItem = {
  kind: BadgeKind;
  title: string;
  rule: string;
  steps: { have: number; need: number } | null;
  onPress: () => void;
};

/** Ecken der Karten und des Bilds: schärfer als die übrigen Karten (Daria, 2026-12-02) */
const CARD_RADIUS = 4;
const SCENE_RADIUS = 2;
/** Kiez: so weit runden die gezeichneten Ecken, verglichen mit den übrigen gezeichneten Karten */
const CARD_CORNER = 0.35;
/** Tinte auf der Farbe der Karte: dunkel oder hell, je nachdem, was mehr Kontrast hat */
const INK_DARK = '#16140F';
const INK_LIGHT = '#FFFFFF';

export function BadgeStack({ items }: { items: BadgeStackItem[] }) {
  return <DayStack radius={CARD_RADIUS} cards={items.map((item, i) => <BadgeStackCard key={item.kind} item={item} seed={i} />)} />;
}

/**
 * Farbe der Karte: der sanfte Ton, den Daria der Szene gegeben hat, der Rahmen um die Animation auf der Detailseite
 * (`SCENE_FRAME`, z. B. #C2C9ED für Lots:in). Daria, 2026-12-02: „der Hintergrund der jeweiligen Karte in der Farbe die
 * ich der Animation (dem Kreis) gegeben habe“, „meine Farbe war aber ganz sanftes Lila“. In jedem Look gleich.
 */
function cardColorOf(kind: BadgeKind): string {
  return SCENE_FRAME[kind];
}

function BadgeStackCard({ item, seed }: { item: BadgeStackItem; seed: number }) {
  const veil = useContext(CardVeil);
  const report = useContext(StackHead);
  const still = useReduceMotion();
  const [width, setWidth] = useState(0);
  const fill = cardColorOf(item.kind);
  // Mono: Das Fach im Stapel zieht den Rand um die Karte. Die Fläche liegt innen und rundet darum um die Randbreite
  // enger, sonst blitzt in den Ecken der Grund zwischen Rand und Fläche durch (Daria, 2026-12-02: „Glitch“)
  const edge = (StyleSheet.flatten(stackStyles.slot) as { borderWidth?: number }).borderWidth ?? 0;
  const corner = { borderRadius: Math.max(0, CARD_RADIUS - edge) };
  const ink = inkOn(fill);
  // Im Stapel zugeklappt ist eine hintere Karte ein leeres Blatt, so hoch wie die vordere: Die Hülle endet dort, Fläche
  // und Rahmen schrumpfen mit (wie die Karten im Kalender)
  return (
    <Animated.View style={veil ? { maxHeight: veil.clip } : null}>
    <Pressable
      accessibilityRole="button"
      onPress={item.onPress}
      style={({ pressed }) => [styles.card, corner, { backgroundColor: appLook.isKlartext ? 'transparent' : fill }, veil && styles.shrink, pressed && !veil && styles.pressed]}
    >
      {/* Kiez: gezeichneter Rahmen. Die vordere Karte, die man antippt, mit durchgehender Linie, die hinteren sehr dünn
          wie die Leiste (Daria, 2026-12-02). Die Strichelung für „noch offen“ entfällt hier: Offen sind alle Karten
          des Stapels, die Linie sagt jetzt, welche vorn liegt. */}
      {appLook.isKlartext ? (
        <HandFrame fill={fill} line={color.text.primary} seed={seed} width={veil ? stroke.ultraThin : stroke.primary} corner={CARD_CORNER} />
      ) : null}
      <Animated.View style={[styles.body, veil ? { opacity: veil.veil } : null]}>
        {/* Aufgefächert schaut die Karte bis unter den Namen heraus; der Stapel rechnet mit 14 Rand oben */}
        <View onLayout={(e) => report?.(e.nativeEvent.layout.height + PAD - 14)}>
          <Text style={[styles.title, { color: ink }]} numberOfLines={1}>
            {item.title}
          </Text>
        </View>
        <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
          {width ? <BadgeCardScene kind={item.kind} width={width} radius={SCENE_RADIUS} playing={!veil} still={still} /> : null}
        </View>
        <View style={styles.foot}>
          <Text style={[styles.rule, { color: withAlpha(ink, 0.78) }]}>{item.rule}</Text>
          {item.steps ? <ProgressBar have={item.steps.have} need={item.steps.need} id={item.kind} ink={ink} /> : null}
        </View>
      </Animated.View>
    </Pressable>
    </Animated.View>
  );
}

/** Dunkle oder helle Tinte, je nachdem, was auf `bg` mehr Kontrast hat (WCAG) */
function inkOn(bg: string): string {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l = lum(bg);
  const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  return contrast(l, lum(INK_DARK)) >= contrast(l, lum(INK_LIGHT)) ? INK_DARK : INK_LIGHT;
}

/** Innenabstand der Karte: mehr Luft als die übrigen Karten (Daria, 2026-12-02: „mehr Space“) */
const PAD = space[24];

const styles = themed(() => StyleSheet.create({
  card: { overflow: appLook.isKlartext ? 'visible' : 'hidden' },
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.85 },
  // Name, Bild, Regel mit Balken: je 20 Abstand; Regel und Balken gehören zusammen (12)
  // Unten etwas mehr Luft unter dem Balken (Daria, 2026-12-02: „ein Bisschen mehr Space unten“)
  body: { padding: PAD, paddingBottom: space[32], gap: space[20] },
  foot: { gap: space[12] },
  title: { ...text.cardTitle },
  rule: { ...text.reading },
}));

