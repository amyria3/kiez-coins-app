import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { themed, color, radius, space, stroke, text } from '@kiezcoins/ui/theme/tokens';
import { Frost } from './Glass';
import { KeyboardArea } from './Keyboard';
import { Text } from './T';

/**
 * Dialog über der App (2026-11-30: ein Rahmen für Meldungen, Weiterposten beim Löschen und Teilen): unscharfer Grund,
 * Karte 360 breit, Titel, Nachricht, Inhalt, Knöpfe untereinander. Tippen auf den Grund ruft `onDismiss`.
 * `avoidKeyboard`: Die Karte rückt am Handy über die Tastatur, z. B. bei einem Notizfeld im Inhalt.
 */
export function Dialog({
  title,
  message,
  messageNoTranslate,
  onDismiss,
  avoidKeyboard,
  children,
  buttons,
}: {
  title: string;
  message?: string;
  /** Nachricht ist schon übersetzt oder enthält Namen */
  messageNoTranslate?: boolean;
  onDismiss?: () => void;
  avoidKeyboard?: boolean;
  /** Inhalt zwischen Nachricht und Knöpfen */
  children?: ReactNode;
  buttons: ReactNode;
}) {
  const card = (
    <Frost style={styles.card} contentStyle={styles.inner}>
      <View accessibilityRole="alert" accessibilityViewIsModal style={styles.alert}>
        <Text style={styles.title}>{title}</Text>
        {message ? <Text noTranslate={messageNoTranslate} style={styles.message}>{message}</Text> : null}
        {children}
        <View style={styles.buttons}>{buttons}</View>
      </View>
    </Frost>
  );
  return (
    <Frost scrim style={styles.backdrop} contentStyle={avoidKeyboard ? styles.fill : styles.center}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityLabel={t('Schließen')} onPress={onDismiss} />
      {avoidKeyboard ? <KeyboardArea style={styles.center}>{card}</KeyboardArea> : card}
    </Frost>
  );
}

const styles = themed(() => StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 1000 },
  fill: { flex: 1 },
  // flex-col, Karte mittig. Ausnahme vom Seitenrand: Der Dialog schwebt über der Seite, 24 Luft rundum trennen ihn
  // sichtbar vom Rand, auch am Handy.
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[24] },
  // Bewusst schmaler als das Fenster: ein Dialog ist eine kurze Frage, keine Seite. Höchstens 360.
  card: { width: '100%', maxWidth: 360, borderRadius: radius.xl, borderWidth: stroke.thin, borderColor: color.line.hairline },
  inner: { padding: space[24] },
  alert: { gap: space[8] },
  title: { ...text.title, color: color.text.primary },
  message: { ...text.body, color: color.text.secondary },
  buttons: { marginTop: space[16], gap: space[8] },
}));
