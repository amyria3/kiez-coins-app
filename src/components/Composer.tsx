import { useId, useState, type ReactNode, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, View, type NativeSyntheticEvent, type StyleProp, type TextInputContentSizeChangeEventData, type ViewStyle } from 'react-native';
import Svg, { Defs, G, Mask, Path, Rect } from 'react-native-svg';
import { Image } from 'expo-image';

import { appLook } from '../theme/look';
import { useFocusColor } from '../theme/signal';
import { themed, color, radius, size, space, stroke, text, groundStyle, withAlpha } from '../theme/tokens';
import type { ImageSource } from '../data/types';
import { IconButton } from './IconButton';
import { Icon, ICON_AIR, ICON_SCALE } from './icons/Icon';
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

/**
 * Senden-Knopf: Das gezeichnete Rechteck ist so hoch wie die Kamera daneben, flach und breit (Maria Arkadieff, 2026-12-23:
 * „unten zu viel Luft“, „kann insgesamt länger sein, also breiter“), das Flugzeug groß und ragt oben deutlich
 * heraus (Maria Arkadieff, 2026-12-23: „Der Rechteck selbst dient dazu, dass das Button nicht so riesig sein muss oder
 * der Flugzeug darin nicht so mini klein sein muss“). Maße in pt, der Kasten darum ist die Tippfläche.
 */
const SEND_BOX_W = 46;
const SEND_BOX_H = 44;
const RECT_W = 40;
const RECT_H = 18;
const RECT_X = (SEND_BOX_W - RECT_W) / 2;
/** Unterkante des Rechtecks auf Höhe der Kamera-Unterkante */
const RECT_Y = SEND_BOX_H - RECT_H - 6;
const PLANE = 18;
/** Gezeichnete Höhe des Flugzeugs: Icon rechnet `size` × ICON_SCALE, im Klartext-Look mit ICON_AIR Rand rundum */
const PLANE_DRAWN = Math.round(PLANE * ICON_SCALE);
/** Spitze des Flugzeugs im Icon (icons/svgs.ts, submit: 18,4 | 1,7 von 35) */
const TIP_X = 0.525;
const TIP_Y = 0.05;
/** So weit ragt das Flugzeug über die Oberkante des Rechtecks (Anteil seiner gezeichneten Höhe) */
const PLANE_OUT = 0.4;
/** Lücke in der Oberkante: halbe Breite des Flugzeugs dort, plus Luft */
const GAP = PLANE_DRAWN * 0.25 + space[4] / 2;

/**
 * Senden in der Chat-Eingabe, im Chat mit Menschen und beim Kater: ein kleines Rechteck im selben gezeichneten Strich
 * wie Karten und Blasen (handRectPath, Maria Arkadieff, 2026-12-23: „in einem ebenso gezeichneten Rechteck wäre gut“),
 * darüber das Flugzeug. Wo es die Oberkante kreuzt, ist die Linie unterbrochen (Maria Arkadieff, 2026-12-23).
 * - Leeres Feld: Rechteck als Umriss wie die Kamera daneben.
 * - Gibt es etwas zu senden: Rechteck gefüllt; im Rechteck ist das Flugzeug hell, darüber bleibt es in Tinte.
 */
export function ComposerSend({ canSend, onPress, accessibilityLabel }: { canSend: boolean; onPress: () => void; accessibilityLabel: string }) {
  const id = `send${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const inset = stroke.primary / 2;
  // Spitze mittig über dem Rechteck
  const air = appLook.isKlartext ? ICON_AIR : 0;
  const planeAt = { left: SEND_BOX_W / 2 - TIP_X * PLANE_DRAWN - air, top: RECT_Y - PLANE_DRAWN * (TIP_Y + PLANE_OUT) - air };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !canSend }}
      onPress={onPress}
      disabled={!canSend}
      style={({ pressed }) => [styles.send, pressed && styles.sendPressed]}
    >
      <Svg width={SEND_BOX_W} height={SEND_BOX_H} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <Mask id={id} x="0" y="0" width={SEND_BOX_W} height={SEND_BOX_H} maskUnits="userSpaceOnUse">
            <Rect x="0" y="0" width={SEND_BOX_W} height={SEND_BOX_H} fill="white" />
            <Rect x={SEND_BOX_W / 2 - GAP} y={RECT_Y - 1} width={GAP * 2} height={stroke.primary * 2 + 2} fill="black" />
          </Mask>
        </Defs>
        <G transform={`translate(${RECT_X} ${RECT_Y})`}>
          <Path d={handRectPath(RECT_W, RECT_H, 1, inset, false, 0.5)} fill={canSend ? color.accent.primary : 'none'} />
        </G>
        <G mask={`url(#${id})`}>
          <G transform={`translate(${RECT_X} ${RECT_Y})`}>
            <Path d={handRectPath(RECT_W, RECT_H, 1, inset, false, 0.5)} fill="none" stroke={color.text.primary} strokeWidth={stroke.primary} />
          </G>
        </G>
      </Svg>
      <View style={[styles.plane, planeAt]} pointerEvents="none">
        <Icon name="submit" size={PLANE} color={color.text.primary} />
      </View>
      {canSend ? (
        // Im gefüllten Rechteck hell: dasselbe Flugzeug, auf die Fläche zugeschnitten
        <View style={styles.planeClip} pointerEvents="none">
          <View style={[styles.plane, { left: planeAt.left - RECT_X - stroke.primary, top: planeAt.top - RECT_Y - stroke.primary }]}>
            <Icon name="submit" size={PLANE} color={color.text.onAccent} />
          </View>
        </View>
      ) : null}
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
  send: { width: SEND_BOX_W, height: SEND_BOX_H },
  sendPressed: { opacity: 0.7 },
  plane: { position: 'absolute' },
  // Fläche des Rechtecks ohne seine Linie
  planeClip: { position: 'absolute', left: RECT_X + stroke.primary, top: RECT_Y + stroke.primary, width: RECT_W - 2 * stroke.primary, height: RECT_H - 2 * stroke.primary, overflow: 'hidden' },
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
