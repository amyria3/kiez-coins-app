import { useState, type ReactNode, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, View, type NativeSyntheticEvent, type StyleProp, type TextInputContentSizeChangeEventData, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';

import { appLook } from '@kiezcoins/ui/theme/look';
import { useFocusColor } from '@kiezcoins/ui/theme/signal';
import { themed, color, radius, size, space, stroke, text, groundStyle, withAlpha } from '@kiezcoins/ui/theme/tokens';
import type { ImageSource } from '../data/types';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { HandShape } from '@kiezcoins/ui/components/Button';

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
  before,
  children,
}: {
  variant: 'comment' | 'chat';
  /** Rand in der Fokusfarbe, z. B. beim Schreiben oder wenn ein Bild darübergezogen wird */
  focused: boolean;
  /** Lage im Container (Außenabstände) */
  style?: StyleProp<ViewStyle>;
  frameRef?: Ref<View>;
  /**
   * Knopf links neben dem Feld, außerhalb des Rahmens (Kamera, Anhang). Maria Arkadieff, 2026-12-23: „Kamera als
   * getrenntes Icon links vom Feld“, wie Telegram am iPhone.
   */
  before?: ReactNode;
  children: ReactNode;
}) {
  const focusColor = useFocusColor();
  const mono = variant === 'chat' && appLook.isMono;
  const frame = (
    <View ref={frameRef} style={[styles.frame, variant === 'chat' ? styles.chat : styles.comment, mono && styles.chatMono, focused && { borderColor: focusColor }, before ? styles.besideBefore : style]}>
      {children}
    </View>
  );
  if (!before) return frame;
  return (
    <View style={[styles.withBefore, style]}>
      {before}
      {frame}
    </View>
  );
}

/** Höchste Höhe des Felds, danach scrollt es */
const COMPOSER_MAX_HEIGHT = 120;

export const composerInput = themed(() => ({ ...text.body, flex: 1, color: color.text.primary, maxHeight: COMPOSER_MAX_HEIGHT, paddingVertical: space[8] }));

/**
 * Das Feld wächst mit dem Text bis `COMPOSER_MAX_HEIGHT` (Maria Arkadieff, 2026-12-23: „Input kann ruhig wachsen“).
 * iPhone und Android machen das selbst; im Browser bleibt ein Textfeld sonst eine Zeile hoch und schneidet ab.
 */
export function useGrowingInput() {
  const [height, setHeight] = useState<number | undefined>(undefined);
  if (Platform.OS !== 'web') return { style: undefined, onContentSizeChange: undefined };
  return {
    style: height ? { height: Math.min(COMPOSER_MAX_HEIGHT, height) } : undefined,
    onContentSizeChange: (e: NativeSyntheticEvent<TextInputContentSizeChangeEventData>) => setHeight(Math.ceil(e.nativeEvent.contentSize.height)),
  };
}

/**
 * Senden in der Chat-Eingabe, im Chat mit Menschen und beim Kater: erscheint erst, wenn etwas zu senden ist, dann als
 * Primary-Knopf mit dem Flugzeug (Maria Arkadieff, 2026-12-23: „Flugzeugknopf erst, wenn irgendwas drin steht. Als
 * Primary-Knopf.“). Vorher stehen leere Knöpfe nicht herum; Enter sendet am Desktop ohnehin.
 */
export function ComposerSend({ canSend, onPress, accessibilityLabel }: { canSend: boolean; onPress: () => void; accessibilityLabel: string }) {
  if (!canSend) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} hitSlop={4} style={({ pressed }) => [styles.send, pressed && styles.sendPressed]}>
      <HandShape w={SEND_W} h={SEND_H} fill={color.accent.primary} line={color.accent.primaryLine} />
      {/* In einer View, damit das Flugzeug im Web über der absolut liegenden Form gezeichnet wird */}
      <View>
        <Icon name="submit" size={size.icon * 0.9} color={color.text.onAccent} />
      </View>
    </Pressable>
  );
}

/** Primary-Knopf zum Senden: Fläche mit Luft zum Rahmen des Felds rundum, etwas breiter für die gezeichnete Form */
const SEND_W = 48;
const SEND_H = 32;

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
  send: { width: SEND_W, height: SEND_H, alignSelf: 'flex-end', alignItems: 'center', justifyContent: 'center', marginVertical: (size.touchTarget - SEND_H) / 2, marginRight: space[4] },
  sendPressed: { opacity: 0.7 },
  withBefore: { flexDirection: 'row', alignItems: 'flex-end', gap: space[4] },
  besideBefore: { flex: 1 },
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
