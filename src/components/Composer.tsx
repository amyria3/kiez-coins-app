import type { ReactNode, Ref } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';

import { appLook } from '../theme/look';
import { useFocusColor } from '../theme/signal';
import { themed, color, radius, space, stroke, text, groundStyle, withAlpha } from '../theme/tokens';
import type { ImageSource } from '../data/types';
import { IconButton } from './IconButton';

/**
 * Rahmen der Eingabezeile mit Senden (2026-12-08, Bestandsaufnahme Komponenten: vorher in Chat und Kommentaren je
 * selbst gebaut). Fläche, Rand und Fokus kommen von hier, Feld und Knöpfe legt die Seite hinein; `composerInput` ist der
 * Stil des Felds. Aktives Feld mit Rand in der Fokusfarbe wie alle Eingabefelder (Daria, 2026-11-09). Der Rand ist immer
 * da, nur unsichtbar, so springt beim Fokus nichts.
 *
 * - `comment`: Pille, Knöpfe mittig zur Zeile, rechts mehr Luft neben dem Senden-Knopf (Daria, 2026-11-09).
 * - `chat`: Kasten mit kleiner Ecke, Knopf unten an der letzten Zeile. Im Mono-Look weiß mit Linie statt grau (Daria,
 *   2026-11-28: „This looks inactive“).
 */
export function ComposerFrame({
  variant,
  focused,
  style,
  frameRef,
  children,
}: {
  variant: 'comment' | 'chat';
  /** Rand in der Fokusfarbe, z. B. beim Schreiben oder wenn ein Bild darübergezogen wird */
  focused: boolean;
  /** Lage im Container (Außenabstände) */
  style?: StyleProp<ViewStyle>;
  frameRef?: Ref<View>;
  children: ReactNode;
}) {
  const focusColor = useFocusColor();
  const mono = variant === 'chat' && appLook.isMono;
  return (
    <View ref={frameRef} style={[styles.frame, variant === 'chat' ? styles.chat : styles.comment, mono && styles.chatMono, focused && { borderColor: focusColor }, style]}>
      {children}
    </View>
  );
}

export const composerInput = themed(() => ({ ...text.body, flex: 1, color: color.text.primary, maxHeight: 120, paddingVertical: space[8] }));

/**
 * Gewähltes, noch nicht gesendetes Bild über der Eingabezeile, mit Kreuz zum Entfernen (21.12.2026: vorher in
 * Kommentaren und Chat je selbst gebaut). `style` für den Abstand, den die Seite braucht.
 */
export function ComposerPhoto({ source, removeLabel, onRemove, style }: { source: ImageSource; removeLabel: string; onRemove: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.photo, style]}>
      <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" />
      <View style={styles.photoRemove}>
        <IconButton icon="close" iconSize={14} iconColor={color.shade.white} accessibilityLabel={removeLabel} onPress={onRemove} />
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  photo: { width: 96, height: 96, marginLeft: space[16], borderRadius: radius.md, overflow: 'hidden', backgroundColor: color.bg.surface },
  photoRemove: { position: 'absolute', top: 2, right: 2, borderRadius: radius.full, backgroundColor: withAlpha(color.shade.black, 0.5) },
  frame: {
    flexDirection: 'row',
    gap: space[8],
    backgroundColor: color.bg.surface,
    borderWidth: stroke.focus,
    borderColor: 'transparent',
    // Abstände abzüglich des Rands, damit das Feld so groß bleibt wie vorher
    paddingVertical: space[4] - stroke.focus,
    paddingLeft: space[16] - stroke.focus,
  },
  comment: { alignItems: 'center', paddingRight: space[12] - stroke.focus, borderRadius: radius.full },
  chat: { alignItems: 'flex-end', paddingRight: space[4] - stroke.focus, borderRadius: radius.sm },
  chatMono: {
    backgroundColor: color.bg.screen,
    ...groundStyle,
    borderColor: color.text.primary,
    borderWidth: stroke.primary,
    paddingVertical: space[4] - stroke.primary,
    paddingLeft: space[16] - stroke.primary,
    paddingRight: space[4] - stroke.primary,
  },
}));
