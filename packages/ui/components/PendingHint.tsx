import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import { Text } from './T';

/**
 * Leiser Hinweis, dass Eingaben auf Netz warten (Maria Arkadieff, 2026-12-29: ohne Verbindung speichern). Eine Zeile
 * in der Größe der Beschriftung, in der zweiten Textfarbe, wie „Gespeichert“ (SaveMark) und „Offline“ beim Kater;
 * keine Blase, kein Overlay. Steht nur da, solange etwas wartet. Antippen versucht es sofort.
 * Die Zahl kommt von außen (`useOfflinePending` in @kiezcoins/daten), dieses Paket fragt keine Datenbank.
 */
export function PendingHint({
  count,
  offline,
  onPress,
  style,
}: {
  count: number;
  /** Seite zeigt den gespeicherten Stand, weil das Netz fehlt (Feed); ohne Wartendes steht dann das da */
  offline?: boolean;
  onPress?: () => void;
  style?: StyleProp<TextStyle>;
}) {
  if (!count && !offline) return null;
  return (
    <Text style={[styles.text, style]} accessibilityRole={onPress ? 'button' : 'text'} accessibilityLiveRegion="polite" onPress={onPress}>
      {count
        ? t('{n, plural, one {Eine Änderung wartet} other {# Änderungen warten}} auf Netz.', { n: count })
        : t('Gerade kein Netz – Du siehst den letzten gespeicherten Stand!')}
    </Text>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    text: { ...text.caption, color: color.text.secondary, paddingBottom: space[12] },
  }),
);
