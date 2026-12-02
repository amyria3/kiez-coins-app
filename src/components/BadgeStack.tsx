import { useContext, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import type { BadgeKind } from '../data/badges';
import { appLook } from '../theme/look';
import { themed, color, page, radius, text } from '../theme/tokens';
import { useColumnGap } from '../theme/layout';
import { BadgeCardScene } from './BadgeCardScene';
import { SCENE_FRAME } from './BadgeScene';
import { HandFrame } from './HandFrame';
import { ProgressBar } from './ProgressCard';
import { DayStack } from './routine/stack';
import { CardVeil, StackHead, useReduceMotion } from './routine/shared';
import { Text } from './T';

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

export function BadgeStack({ items }: { items: BadgeStackItem[] }) {
  return <DayStack cards={items.map((item, i) => <BadgeStackCard key={item.kind} item={item} seed={i} />)} />;
}

/** Ton der Karte: der helle Ton des Wassers aus der Szene, leicht in die Fläche gemischt */
function tintOf(kind: BadgeKind): string {
  return mix(color.bg.surface, SCENE_FRAME[kind], appLook.isDark ? 0.14 : 0.42);
}

function BadgeStackCard({ item, seed }: { item: BadgeStackItem; seed: number }) {
  const g = useColumnGap();
  const veil = useContext(CardVeil);
  const report = useContext(StackHead);
  const still = useReduceMotion();
  const [width, setWidth] = useState(0);
  const tint = tintOf(item.kind);
  // Im Stapel zugeklappt ist eine hintere Karte ein leeres Blatt, so hoch wie die vordere: Die Hülle endet dort, Fläche
  // und Rahmen schrumpfen mit (wie die Karten im Kalender)
  return (
    <Animated.View style={veil ? { maxHeight: veil.clip } : null}>
    <Pressable
      accessibilityRole="button"
      onPress={item.onPress}
      style={({ pressed }) => [styles.card, { backgroundColor: appLook.isKlartext ? 'transparent' : tint }, veil && styles.shrink, pressed && !veil && styles.pressed]}
    >
      {/* Kiez: gezeichneter Rahmen, gestrichelt, denn das Abzeichen ist noch offen (Daria, 2026-11-29) */}
      {appLook.isKlartext ? <HandFrame fill={tint} line={color.text.primary} seed={seed} dashed /> : null}
      <Animated.View style={[{ padding: g.inset, gap: g.item }, veil ? { opacity: veil.veil } : null]}>
        {/* Aufgefächert schaut die Karte bis unter den Namen heraus; der Stapel rechnet mit 14 Rand oben */}
        <View onLayout={(e) => report?.(e.nativeEvent.layout.height + g.inset - 14)}>
          <Text style={styles.title} numberOfLines={1}>
            {item.title}
          </Text>
        </View>
        <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
          {width ? <BadgeCardScene kind={item.kind} width={width} radius={page.tileRadius} playing={!veil} still={still} /> : null}
        </View>
        <Text style={styles.rule}>{item.rule}</Text>
        {item.steps ? <ProgressBar have={item.steps.have} need={item.steps.need} id={item.kind} /> : null}
      </Animated.View>
    </Pressable>
    </Animated.View>
  );
}

/** Zwei Farben `#rrggbb` mischen, `t` Anteil von `b` */
function mix(a: string, b: string, t: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(a)) return a;
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

const styles = themed(() => StyleSheet.create({
  card: { borderRadius: radius.md, overflow: appLook.isKlartext ? 'visible' : 'hidden' },
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.85 },
  title: { ...text.cardTitle, color: color.text.primary },
  rule: { ...text.reading, color: color.text.secondary },
}));

