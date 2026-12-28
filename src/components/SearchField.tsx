import { useEffect, useRef, useState, type Ref } from 'react';
import { Animated, BackHandler, Easing, StyleSheet, TextInput, View } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { appLook } from '@kiezcoins/ui/theme/look';
import { useFocusColor } from '@kiezcoins/ui/theme/signal';
import { themed, color, radius, space, stroke, text, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { SEARCH_FADE_MS } from './feed/feedConstants';

/**
 * Das eine Suchfeld der App (2026-12-08, Bestandsaufnahme Komponenten: vorher im Feed und im Teilen-Dialog je selbst
 * gebaut). Breite und Abstand nach außen gibt der Container vor.
 *
 * - `filled` (Standard): Suche im Kiez- und Überall-Feed unter dem Umschalter (Daria, 2026-11-13). Fläche wie der
 *   Umschalter darüber, Rand nur im aktiven Feld, Lupe vorn (Daria, 2026-11-13). Die Lupe ist seit 2026-12-23 das
 *   eigene Icon `search` (Kiez gefüllt, Klartext als Linie, Mono Phosphor). Das Kreuz leert die Suche. Die Webseite
 *   liest dieselben Maße (`.suchfeld`).
 * - `filled` ausfahrend: Suche in einer Seite (`SubScreen` mit `search`, „Dein Konto“, Maria Arkadieff, 28.12.2026). Die
 *   Lupe im Kopf fährt das Feld unter dem Seitentitel aus. Esc schließt es (`onEscape`).
 * - `outlined`: Suche in einer Liste innerhalb eines Dialogs (An Freunde senden, Daria, 2026-11-29): feine Linie in der
 *   Farbe der Zeilen, keine Fläche, keine Lupe, kein Kreuz.
 */
export function SearchField({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  variant = 'filled',
  onClear,
  onFocusChange,
  inputRef,
  onEscape,
}: {
  value: string;
  onChangeText: (value: string) => void;
  /** Bereits übersetzt */
  placeholder: string;
  /** Bereits übersetzt; ohne Angabe der Platzhalter */
  accessibilityLabel?: string;
  variant?: 'filled' | 'outlined';
  onClear?: () => void;
  onFocusChange?: (focused: boolean) => void;
  inputRef?: Ref<TextInput>;
  /** Taste Esc (Desktop) */
  onEscape?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  // Fokus wie in allen Eingabefeldern (useFocusColor), nicht die Akzentfarbe (Daria, 2026-11-13)
  const accent = useFocusColor();
  if (variant === 'outlined') {
    return (
      <View style={styles.outlined}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={color.text.placeholder}
          style={[text.body, styles.outlinedInput]}
          accessibilityLabel={accessibilityLabel ?? placeholder}
        />
      </View>
    );
  }
  return (
    <View style={[styles.filled, appLook.isMono && styles.filledMono, focused && { borderColor: accent }, appLook.isMono && focused && styles.filledMonoFocused]}>
      {/* Lupe behält ihre Größe, auch wenn das Feld schmal wird */}
      <View style={styles.icon}>
        <Icon name="search" size={SEARCH_SIZE} color={color.text.secondary} />
      </View>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={color.text.placeholder}
        selectionColor={accent}
        onKeyPress={onEscape ? (e) => (e.nativeEvent as { key?: string }).key === 'Escape' && onEscape() : undefined}
        accessibilityLabel={accessibilityLabel ?? placeholder}
        returnKeyType="search"
        autoCorrect={false}
        onFocus={() => {
          setFocused(true);
          onFocusChange?.(true);
        }}
        onBlur={() => {
          setFocused(false);
          onFocusChange?.(false);
        }}
        style={styles.filledInput}
      />
      {value && onClear ? <IconButton icon="close" iconSize={16} accessibilityLabel={t('Suche leeren')} onPress={onClear} /> : null}
    </View>
  );
}

/** `Icon` zeichnet die Lupe 1,5-mal so hoch (18 pt), in Mono 1,3-mal (16 pt) */
const SEARCH_SIZE = 12;
/** Breite der Lupe im Layout: Klartext ist am breitesten (37/35 der Höhe plus die Luft rundum aus `Icon`) */
const SEARCH_ICON = 23;
/**
 * Was das Feld neben dem Platzhalter braucht: Innenabstand links (12), Lupe (23), Abstand (8) und rechts so viel Luft
 * wie links (12). Mit der Breite des Platzhalters ergibt das die Breite, ab der er ganz zu lesen ist.
 */
export const SEARCH_FIELD_CHROME = space[12] + SEARCH_ICON + space[8] + space[12];

const styles = themed(() => StyleSheet.create({
  filled: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[8],
    minHeight: 44,
    // Abzüglich des Rands, der immer da ist und nur im aktiven Feld Farbe bekommt; so springt nichts
    // Ruhiger Rand 1,5 statt des dicken Fokusrands (Daria, 2026-11-28, Entwurf A)
    paddingLeft: space[12] - stroke.primary,
    paddingRight: space[4] - stroke.primary,
    borderWidth: stroke.primary,
    borderColor: 'transparent',
    borderRadius: radius.sm,
    backgroundColor: color.bg.surface,
  },
  // Mono: kein graues Feld, sondern eine feine schwarze Linie auf Weiß wie die Knöpfe; aktiv wird die Linie dicker
  // (Daria, 2026-11-28: „grau hervorgehobenen Bereich anders hervorheben“)
  filledMono: {
    backgroundColor: color.bg.screen, ...groundStyle,
    borderWidth: stroke.thin,
    borderColor: color.text.primary,
    paddingLeft: space[12] - stroke.thin,
    paddingRight: space[4] - stroke.thin,
  },
  filledMonoFocused: {
    borderWidth: stroke.focus,
    paddingLeft: space[12] - stroke.focus,
    paddingRight: space[4] - stroke.focus,
  },
  icon: { flexShrink: 0 },
  filledInput: { ...text.body, flex: 1, color: color.text.primary, paddingVertical: space[8] },
  outlined: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[8],
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: color.line.row,
    paddingHorizontal: space[12],
  },
  outlinedInput: { flex: 1, color: color.text.primary, paddingVertical: space[8] },
  // Beim Ausfahren schneidet die Hülle das Feld ab, das Feld selbst behält seine Höhe
  reveal: { overflow: 'hidden' },
}));

/**
 * Suche in einer Seite (Maria Arkadieff, 28.12.2026: „einen versteckten Input, der quasi ausfährt“). `SubScreen` setzt
 * die Lupe in den Kopf und das Feld unter den Seitentitel.
 */
export type PageSearch = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: string;
  onChangeText: (value: string) => void;
  /** Bereits übersetzt */
  placeholder: string;
};

/** Lupe im Kopf: öffnet die Suche, ein zweiter Tipp schließt sie und leert sie */
export function PageSearchButton({ search }: { search: PageSearch }) {
  return (
    <IconButton
      icon="search"
      iconSize={appLook.isMono ? SEARCH_BUTTON_SIZE_MONO : SEARCH_BUTTON_SIZE}
      accessibilityLabel={search.open ? t('Suche schließen') : t('Suchen')}
      onPress={() => search.onOpenChange(!search.open)}
    />
  );
}

/**
 * Das Feld fährt in der Kurve des Suchfelds im Feed aus (weich, ohne Nachschwingen, `SEARCH_FADE_MS`) und bekommt
 * sofort den Fokus. Zu nimmt es auch den Abstand `gap` mit, den der Inhalt sonst vor ihm hielte; so steht die Seite
 * geschlossen genau wie ohne Suche. Esc und am Android der Zurück-Knopf schließen die Suche.
 */
export function PageSearchField({ search, gap }: { search: PageSearch; gap: number }) {
  const { open } = search;
  const anim = useRef(new Animated.Value(open ? 1 : 0)).current;
  const [shown, setShown] = useState(open);
  const [height, setHeight] = useState(0);
  const input = useRef<TextInput>(null);
  const close = useRef(() => search.onOpenChange(false));
  close.current = () => search.onOpenChange(false);
  useEffect(() => {
    if (open) setShown(true);
    anim.stopAnimation();
    Animated.timing(anim, {
      toValue: open ? 1 : 0,
      duration: SEARCH_FADE_MS,
      easing: Easing.bezier(0.4, 0, 0.2, 1),
      useNativeDriver: false,
    }).start(({ finished }) => finished && !open && setShown(false));
    if (!open) {
      input.current?.blur();
      return;
    }
    const focus = setTimeout(() => input.current?.focus(), 0);
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      close.current();
      return true;
    });
    return () => {
      clearTimeout(focus);
      back.remove();
    };
  }, [open, anim]);
  if (!shown) return null;
  return (
    <Animated.View
      style={[
        styles.reveal,
        height
          ? {
              height: anim.interpolate({ inputRange: [0, 1], outputRange: [0, height] }),
              marginTop: anim.interpolate({ inputRange: [0, 1], outputRange: [-gap, 0] }),
              opacity: anim.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.2, 1] }),
            }
          : null,
      ]}
      pointerEvents={open ? 'auto' : 'none'}
    >
      <View onLayout={(e) => setHeight(Math.ceil(e.nativeEvent.layout.height))}>
        <SearchField
          inputRef={input}
          value={search.value}
          onChangeText={search.onChangeText}
          onClear={() => search.onChangeText('')}
          onEscape={() => close.current()}
          placeholder={search.placeholder}
        />
      </View>
    </Animated.View>
  );
}

/** Lupe im Kopf so groß wie im Suchfeld (`SEARCH_SIZE`): optisch so hoch wie das Listen-Icon daneben */
const SEARCH_BUTTON_SIZE = 12;
/** Mono: Lupe und Listen-Icon sind beide aus Phosphor und stehen gleich groß (22) */
const SEARCH_BUTTON_SIZE_MONO = 17;
