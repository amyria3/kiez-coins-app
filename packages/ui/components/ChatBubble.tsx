import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { appLook } from '../theme/look';
import { color, radius, space, text, themed } from '../theme/tokens';
import { HandFrame } from './HandFrame';
import { Text } from './T';
import { useWordScale } from './WordFit';

/**
 * Blase einer Unterhaltung zwischen zwei Menschen: eigene rechts in der Akzentfarbe, die der anderen links. Im Look
 * Klartext dieselbe gezeichnete Blase wie Frage und Antwort (Daria, 2026-11-29: „Wieder nicht einheitlich“), eigene in
 * Tinte mit Spitze rechts, fremde weiß mit Linie und Spitze links. Aus dem Chat von KiezCoins (`ChatThreadView`)
 * hierher gezogen (2026-12-30), damit auch Digital Detox sie nutzt.
 */
export function ChatBubble({
  mine,
  seed,
  body,
  meta,
  onPress,
  accessibilityHint,
  post = false,
  children,
}: {
  mine: boolean;
  /** Zufall der gezeichneten Linie, je Nachricht gleich */
  seed: number;
  body?: string;
  /** Zeile unten rechts, z. B. die Uhrzeit */
  meta: string;
  onPress?: () => void;
  accessibilityHint?: string;
  /** Mit einer Post-Karte: breiter, Text eingerückt */
  post?: boolean;
  /** Steht über dem Text, z. B. eine Post-Karte oder ein Anhang */
  children?: ReactNode;
}) {
  // Große Systemschrift (2026-12-30): Der Text wächst nur so weit, dass sein längstes Wort in die Blase passt
  const words = useWordScale(body ? [body] : [], styles.body);
  const maxScale = words.scaleFor(words.space * 0.8 - (post ? 24 : space[12] * 2));
  return (
    <View onLayout={words.onSpace} style={[styles.row, mine ? styles.right : styles.left]}>
      {words.probe}
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityHint={accessibilityHint}
        style={[styles.bubble, mine ? styles.mine : styles.theirs, post ? styles.post : null, appLook.isKlartext && styles.drawn]}
      >
        {appLook.isKlartext ? <HandFrame fill={mine ? color.text.primary : color.bg.screen} line={color.text.primary} seed={seed} tail={mine ? 'right' : true} /> : null}
        {children}
        {body ? (
          <Text maxFontSizeMultiplier={maxScale} style={[styles.body, mine ? styles.bodyMine : null, post ? styles.inset : null]} selectable>
            {body}
          </Text>
        ) : null}
        <Text style={[styles.time, mine ? styles.timeMine : null, post ? styles.inset : null]}>{meta}</Text>
      </Pressable>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    row: { flexDirection: 'row' },
    left: { justifyContent: 'flex-start' },
    right: { justifyContent: 'flex-end' },
    bubble: { maxWidth: '80%', paddingVertical: space[8], paddingHorizontal: space[12], borderRadius: radius.xl, gap: space[2] },
    mine: { backgroundColor: color.accent.primary, borderBottomRightRadius: space[4] },
    theirs: { backgroundColor: color.bg.surface, borderBottomLeftRadius: space[4] },
    post: { width: 260, maxWidth: '80%', paddingTop: space[6], paddingHorizontal: space[6] },
    drawn: { backgroundColor: 'transparent' },
    inset: { paddingHorizontal: space[6] },
    body: { ...text.body, color: color.text.primary },
    bodyMine: { color: color.text.onAccent },
    time: { ...text.caption, color: color.text.secondary, alignSelf: 'flex-end' },
    timeMine: { color: color.text.onAccent, opacity: 0.6 },
  }),
);
