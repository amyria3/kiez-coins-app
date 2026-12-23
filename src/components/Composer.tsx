import { useId, useState, type ReactNode, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, View, type NativeSyntheticEvent, type StyleProp, type TextInputContentSizeChangeEventData, type ViewStyle } from 'react-native';
import Svg, { Defs, Mask, Path, Rect } from 'react-native-svg';
import { Image } from 'expo-image';

import { appLook } from '../theme/look';
import { useFocusColor } from '../theme/signal';
import { themed, color, radius, size, space, stroke, text, groundStyle, withAlpha } from '../theme/tokens';
import type { ImageSource } from '../data/types';
import { IconButton } from './IconButton';
import { Icon } from './icons/Icon';
import { handRectPath } from './HandFrame';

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

/** Größe des Senden-Knopfs in der Chat-Eingabe: etwas breiter als hoch, damit er als Rechteck lesbar ist */
const SEND_W = 44;
const SEND_H = 38;

/** Das Papierflugzeug: Größe und wie weit seine Spitze über die Oberkante ragt (Anteil der Größe) */
const PLANE = 22;
const PLANE_OUT = 0.2;
/** Spitze des Flugzeugs im Icon: 5 % unter dessen Oberkante (icons/svgs.ts, submit) */
const PLANE_TIP = 0.05;
/** So weit rückt das mittig stehende Flugzeug nach oben, damit die Spitze PLANE_OUT über die Oberkante ragt */
const PLANE_LIFT = (SEND_H - PLANE) / 2 + PLANE * (PLANE_TIP + PLANE_OUT);

/**
 * Senden in der Chat-Eingabe, im Chat mit Menschen und beim Kater: ein Rechteck im selben gezeichneten Strich wie die
 * Karten und Blasen (handRectPath, Maria Arkadieff, 2026-12-23: „in einem ebenso gezeichneten Rechteck wäre gut“).
 * - Leeres Feld: nur Umriss wie die Kamera daneben. Das Flugzeug schaut oben über das Rechteck hinaus, die Linie ist
 *   dort unterbrochen (Maria Arkadieff, 2026-12-23).
 * - Gibt es etwas zu senden: gefüllt, das Flugzeug sitzt in der Fläche, damit es in der Akzentfläche lesbar bleibt.
 */
export function ComposerSend({ canSend, onPress, accessibilityLabel }: { canSend: boolean; onPress: () => void; accessibilityLabel: string }) {
  const id = `send${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const inset = stroke.primary / 2;
  // Lücke in der Oberkante, so breit wie das Flugzeug dort, plus etwas Luft
  const gap = PLANE * 0.2 + space[4];
  const out = !canSend;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !canSend }}
      onPress={onPress}
      disabled={!canSend}
      style={({ pressed }) => [styles.send, pressed && styles.sendPressed]}
    >
      <Svg width={SEND_W} height={SEND_H} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <Mask id={id} x="0" y="0" width={SEND_W} height={SEND_H} maskUnits="userSpaceOnUse">
            <Rect x="0" y="0" width={SEND_W} height={SEND_H} fill="white" />
            {out ? <Rect x={SEND_W / 2 - gap} y="0" width={gap * 2} height={stroke.primary * 2 + 1} fill="black" /> : null}
          </Mask>
        </Defs>
        <Path
          d={handRectPath(SEND_W, SEND_H, 1, inset, false, 0.7)}
          fill={canSend ? color.accent.primary : 'none'}
          stroke={canSend ? color.accent.primaryLine : color.text.primary}
          strokeWidth={stroke.primary}
          mask={`url(#${id})`}
        />
      </Svg>
      <View style={out ? styles.planeOut : undefined}>
        <Icon name="submit" size={canSend ? size.icon * 0.8 : PLANE} color={canSend ? color.text.onAccent : color.text.primary} />
      </View>
    </Pressable>
  );
}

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
  send: { width: SEND_W, height: SEND_H, alignItems: 'center', justifyContent: 'center' },
  sendPressed: { opacity: 0.7 },
  // Spitze des Flugzeugs über der Oberkante
  planeOut: { transform: [{ translateY: -PLANE_LIFT }] },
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
