import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, Text as NativeText, View, type LayoutChangeEvent, type NativeSyntheticEvent, type StyleProp, type TextInputContentSizeChangeEventData, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';

import { appLook } from '@kiezcoins/ui/theme/look';
import { useFocusColor } from '@kiezcoins/ui/theme/signal';
import { themed, color, radius, size, space, stroke, text, groundStyle, withAlpha } from '@kiezcoins/ui/theme/tokens';
import type { ImageSource } from '../data/types';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { HandShape } from '@kiezcoins/ui/components/Button';
import { revealFocused } from '@kiezcoins/ui/components/Nudge';

/**
 * Rahmen der Eingabezeile mit Senden (2026-12-08, Bestandsaufnahme Komponenten: vorher in Chat und Kommentaren je
 * selbst gebaut). Fläche, Rand und Fokus kommen von hier, Feld und Knöpfe legt die Seite hinein; `composerStyles.input`
 * ist der Stil des Felds. Aktives Feld mit Rand in der Fokusfarbe wie alle Eingabefelder (Daria, 2026-11-09). Der Rand ist immer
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

/** Abstand des Felds oben und unten im Rahmen (`composerStyles.input`) */
const COMPOSER_PAD = space[8];

/**
 * Stil des Felds im Rahmen. Der Abstand oben und unten liegt außen am Feld (margin), nicht innen (padding): Innen
 * rollte er beim Scrollen mit dem Text weg, und ein Feld mit mehr Zeilen, als es zeigt, zeigte oben eine halbe Zeile
 * ohne Abstand (Prüfung im Simulator, 2026-12-30). So zeigt es immer ganze Zeilen mit dem Abstand darum.
 *
 * In einem `StyleSheet` gelesen (`composerStyles.input`), nicht als ganzes `themed()`-Objekt: Das ist ein Proxy, und
 * Entwicklungs-Builds frieren Stile ein. Danach brach jedes Lesen ab („trap result is configurable but target
 * property is non-configurable“), Debug-Builds stürzten beim ersten Textfeld ab.
 */
export const composerStyles = themed(() =>
  StyleSheet.create({
    input: { ...text.body, flex: 1, color: color.text.primary, paddingTop: 0, paddingBottom: 0, marginVertical: COMPOSER_PAD },
  }),
);

/**
 * Das Feld wächst mit dem Text (Maria Arkadieff, 2026-12-23: „Input kann ruhig wachsen“), bis `maxLines` Zeilen, erst
 * danach scrollt es innen. Die Höchsthöhe entscheidet jedes Feld selbst, mit Begründung an der Stelle (Maria Arkadieff,
 * 2026-12-29: „Die maximale Höhe muss einzeln entschieden werden“). Ist das Feld leer, etwa nach dem Abschicken, hat es
 * wieder eine Zeile.
 *
 * Wächst es, rückt es ins Bild (`revealFocused`): Das aktive Feld steht immer über der Tastatur, auch wenn es nach
 * unten länger wird (UX_UI_Regeln, Daria 2026-11-15).
 *
 * Woher die Höhe kommt:
 * - iPhone: Eine unsichtbare Kopie des Texts (`mirror`) in derselben Schrift und Breite misst die Höhe bei jedem
 *   Tastendruck. iOS meldet `onContentSizeChange` nur nach einer Änderung des Layouts (RCTTextInputComponentView,
 *   `updateLayoutMetrics`), und das Feld wuchs nicht von selbst: Es wurde erst nach dem Abschicken höher (Maria
 *   Arkadieff, 2026-12-29, 00:14: „Das Input ist vertikal gewachsen, allerdings erst NACHDEM ich abgeschickt habe“).
 * - Android und Browser: aus der gemeldeten Textgröße (`onContentSizeChange` kommt dort bei jeder Änderung). Im
 *   Browser bliebe ein Textfeld sonst eine Zeile hoch und schnitte ab.
 *
 * Die Höhe ist die des Texts, ohne Innenabstand oben und unten (`paddingTop`/`paddingBottom` 0 am Feld, Abstand außen
 * wie in `composerStyles.input`). Höchstens `maxLines` ganze Zeilen: Rollt der Text innen, steht keine Zeile halb im
 * Bild.
 *
 * Gebrauch: `style`, `onLayout`, `onContentSizeChange` und `webRows` ans Feld, `mirror` daneben in denselben Rahmen.
 * `side`: Innenabstand und Rand des Felds links und rechts zusammen, wenn es sie selbst hat.
 */
export function useGrowingInput(value: string, maxLines: number, side = 0) {
  const [height, setHeight] = useState<number | undefined>(undefined);
  const [width, setWidth] = useState(0);
  const last = useRef(0);
  const empty = !value;
  const ios = Platform.OS === 'ios';
  useEffect(() => {
    if (empty && !ios) setHeight(undefined);
  }, [empty, ios]);
  const lineHeight = text.body.lineHeight;
  const maxHeight = maxLines * lineHeight;
  const grow = (h: number) => {
    // Größer geworden, solange man schreibt: nach dem neuen Layout ins Bild holen
    if (last.current && h > last.current + 1) setTimeout(revealFocused, 0);
    last.current = h;
    // Rundungen der Pixeldichte (±1–2 px) lösen kein neues Rendern aus
    setHeight((prev) => (prev && Math.abs(h - prev) <= 2 ? prev : h));
  };
  const shown = ios || !empty ? height : undefined;
  return {
    // Mindestens eine ganze Zeile: Arabisch maß die leere Kopie zu niedrig, der Platzhalter war oben und unten
    // abgeschnitten (2026-12-30, Simulator, Detox „Vertrauensperson“)
    style: shown ? { maxHeight, height: Math.max(lineHeight, Math.min(maxHeight, shown)) } : { maxHeight },
    // Browser: Ein Textfeld wäre sonst zwei Zeilen hoch und der Platzhalter säße oben (Daria, 2026-11-09)
    webRows: (Platform.OS === 'web' ? { rows: 1 } : {}) as object,
    onLayout: ios ? (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width)) : undefined,
    onContentSizeChange: ios
      ? undefined
      : (e: NativeSyntheticEvent<TextInputContentSizeChangeEventData>) => {
          // Ein leeres Feld meldet im Browser noch die alte Höhe (die gemeldete Größe ist nie kleiner als das Feld)
          if (!empty) grow(Math.ceil(e.nativeEvent.contentSize.height));
        },
    // Die Kopie liegt unsichtbar hinter dem Feld und nimmt keinen Platz; ein Zeichen ohne Breite am Ende misst auch
    // eine leere letzte Zeile nach einem Umbruch mit
    mirror:
      ios && width > side ? (
        <NativeText
          aria-hidden
          pointerEvents="none"
          style={[text.body, mirrorStyles.mirror, { width: width - side }]}
          onLayout={(e) => grow(Math.ceil(e.nativeEvent.layout.height))}
        >
          {value + '\u200B'}
        </NativeText>
      ) : null,
  };
}

const mirrorStyles = StyleSheet.create({
  mirror: { position: 'absolute', left: 0, top: 0, opacity: 0 },
});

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
