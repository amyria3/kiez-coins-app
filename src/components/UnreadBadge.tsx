import { StyleSheet, View } from 'react-native';

import { Text } from './T';
import { themed, color, radius, space, text } from '../theme/tokens';

/**
 * Zeichen für Ungelesenes am Chat-Icon (Tab-Leiste, Seitenleiste). Maria Arkadieff, 2026-12-23: Die kleine Lampe
 * „muss etwas dominanter sein. Geht sehr unter. Elegant und unaufdringlich … mehr an dem orientieren, was gerade
 * standard ist“. Üblich ist heute eine Zahl im Kreis am Icon (iOS, WhatsApp, Telegram, Instagram); in Seitenleisten
 * mit Namen steht die Zahl am Ende der Zeile (Slack, Gmail, Mail). Ohne Zahl (nur eine Freundschaftsanfrage) bleibt es
 * ein Punkt, etwas größer als vorher.
 *
 * `BADGE_STYLE` wählt die Fassung, bis Maria entschieden hat:
 * - `dot`: größerer Punkt (10 statt 8), Ring in der Farbe der Leiste
 * - `count`: Zahl im Kreis am Icon, auch am Desktop
 * - `countLine`: Zahl im Kreis am Icon am Handy, am Desktop mit Namen am Ende der Zeile
 */
export type BadgeStyle = 'dot' | 'count' | 'countLine';
export const BADGE_STYLE: BadgeStyle = 'countLine';

/** Mehr als 99 schreibt man „99+“ */
const label = (n: number) => (n > 99 ? '99+' : String(n));

/** Am Icon oben rechts, `ring`: Farbe des Grunds dahinter, damit sich das Zeichen vom Icon löst. `count` 0: nur der Punkt. */
export function UnreadBadge({ count, ring, style }: { count: number; ring: string; style?: object }) {
  const asNumber = BADGE_STYLE !== 'dot' && count > 0;
  return (
    <View
      pointerEvents="none"
      style={[asNumber ? styles.count : styles.dot, { borderColor: ring }, style]}
    >
      {asNumber ? <Text style={styles.number}>{label(count)}</Text> : null}
    </View>
  );
}

/** Zahl am Ende einer Zeile mit Namen (Seitenleiste am Desktop), ohne Ring */
export function UnreadCount({ count }: { count: number }) {
  return (
    <View pointerEvents="none" style={[styles.count, styles.inline]}>
      <Text style={styles.number}>{label(count)}</Text>
    </View>
  );
}

/** Höhe der Zahl im Kreis; der Ring liegt außen darum */
const COUNT = 18;
const RING = 2;
const DOT = 10;

const styles = themed(() =>
  StyleSheet.create({
    dot: {
      position: 'absolute',
      width: DOT + 2 * RING,
      height: DOT + 2 * RING,
      borderRadius: radius.full,
      borderWidth: RING,
      backgroundColor: color.accent.unread,
    },
    count: {
      position: 'absolute',
      minWidth: COUNT + 2 * RING,
      height: COUNT + 2 * RING,
      paddingHorizontal: space[4],
      borderRadius: radius.full,
      borderWidth: RING,
      backgroundColor: color.accent.unread,
      alignItems: 'center',
      justifyContent: 'center',
    },
    inline: { position: 'relative', borderWidth: 0, minWidth: COUNT, height: COUNT, paddingHorizontal: space[6], marginLeft: 'auto' },
    // Ziffern gleich breit, damit „1“ und „8“ denselben Kreis füllen
    number: {
      ...text.tag,
      color: color.text.onUnread,
      fontVariant: ['tabular-nums'],
      includeFontPadding: false,
    },
  }),
);
