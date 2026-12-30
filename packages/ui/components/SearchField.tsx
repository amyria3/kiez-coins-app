import { useEffect, useRef, useState, type Ref } from 'react';
import { Animated, BackHandler, Easing, StyleSheet, TextInput, View } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { appLook } from '@kiezcoins/ui/theme/look';
import { useFocusColor } from '@kiezcoins/ui/theme/signal';
import { themed, color, radius, space, stroke, text, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { MAX_FONT_SCALE } from '@kiezcoins/ui/components/T';

/** Suchfeld ein- und ausblenden, im Feed und in Seiten */
export const SEARCH_FADE_MS = 380;

/**
 * Das eine Suchfeld der App (2026-12-08, Bestandsaufnahme Komponenten: vorher im Feed und im Teilen-Dialog je selbst
 * gebaut). Breite und Abstand nach außen gibt der Container vor.
 *
 * - `filled` (Standard): Suche im Kiez- und Überall-Feed unter dem Umschalter (Daria, 2026-11-13). Fläche wie der
 *   Umschalter darüber, Rand nur im aktiven Feld, Lupe vorn (Daria, 2026-11-13). Die Lupe ist seit 2026-12-23 das
 *   eigene Icon `search` (Kiez gefüllt, Klartext als Linie, Mono Phosphor). Das Kreuz leert die Suche. Die Webseite
 *   liest dieselben Maße (`.suchfeld`).
 * - `filled` ausfahrend: Suche in einer Seite (`SubScreen` mit `search`, „Dein Konto“, Maria Arkadieff, 28.12.2026). Die
 *   Lupe im Kopf wird an ihrer Stelle zum Feld (`PageSearchBar`). Kreuz und Esc schließen es (`onClose`, `onEscape`).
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
  onClose,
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
  /** Ausfahrendes Feld: Das Kreuz steht immer da und schließt die Suche (statt sie nur zu leeren) */
  onClose?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  // Fokus wie in allen Eingabefeldern (useFocusColor), nicht die Akzentfarbe (Daria, 2026-11-13)
  const accent = useFocusColor();
  if (variant === 'outlined') {
    return (
      <View style={styles.outlined}>
        <TextInput
          maxFontSizeMultiplier={MAX_FONT_SCALE}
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
        maxFontSizeMultiplier={MAX_FONT_SCALE}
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
      {onClose ? (
        <IconButton icon="close" iconSize={16} accessibilityLabel={t('Suche schließen')} onPress={onClose} />
      ) : value && onClear ? (
        <IconButton icon="close" iconSize={16} accessibilityLabel={t('Suche leeren')} onPress={onClear} />
      ) : null}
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
  // `minWidth: 0`: Im Browser hat ein Eingabefeld sonst eine Mindestbreite (rund 20 Zeichen) und schöbe das Kreuz aus
  // einem schmalen Feld, etwa während das Feld aus der Lupe aufgeht
  filledInput: { ...text.body, flex: 1, minWidth: 0, color: color.text.primary, paddingVertical: space[8] },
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
  bar: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end' },
  // Schmaler als sein Inhalt, solange es aufgeht: Der Rand schneidet ab, was noch nicht Platz hat
  barField: { overflow: 'hidden' },
}));

/**
 * Suche in einer Seite (Maria Arkadieff, 28.12.2026: „einen versteckten Input, der quasi ausfährt“). `SubScreen` setzt
 * die Lupe in den Kopf; dort fährt auch das Feld aus.
 */
export type PageSearch = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: string;
  onChangeText: (value: string) => void;
  /** Bereits übersetzt */
  placeholder: string;
};

/**
 * Lupe im Kopf, die zum Suchfeld wird (Maria Arkadieff, 28.12.2026: „Suchleiste muss dort sein, wo Lupe stand. Das als
 * grundsätzliche UX Regel“). Ein Tipp auf die Lupe zieht das Feld von ihrer Stelle nach links auf, bis an den Weg
 * zurück; die Lupe des Felds steht dabei genau da, wo eben der Knopf war, und wandert mit der linken Kante. Das Feld
 * bekommt sofort den Fokus. Das Kreuz, Esc und am Android der Zurück-Knopf schließen und leeren die Suche, und das Feld
 * fährt in die Lupe zurück. Kurve wie das Suchfeld im Feed (weich, ohne Nachschwingen, `SEARCH_FADE_MS`).
 *
 * `onWideChange` meldet, solange das Feld steht oder noch zurückfährt: So lange gibt der Kopf ihm die ganze Breite
 * (`NavigationBar toolWide`).
 */
export function PageSearchBar({ search, onWideChange }: { search: PageSearch; onWideChange: (wide: boolean) => void }) {
  const { open } = search;
  const anim = useRef(new Animated.Value(open ? 1 : 0)).current;
  const [shown, setShown] = useState(open);
  const [width, setWidth] = useState(0);
  const input = useRef<TextInput>(null);
  const close = useRef(() => search.onOpenChange(false));
  close.current = () => search.onOpenChange(false);
  const wide = useRef(onWideChange);
  wide.current = onWideChange;
  useEffect(() => {
    if (open) {
      setShown(true);
      wide.current(true);
    }
    anim.stopAnimation();
    Animated.timing(anim, {
      toValue: open ? 1 : 0,
      duration: SEARCH_FADE_MS,
      easing: Easing.bezier(0.4, 0, 0.2, 1),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished && !open) {
        setShown(false);
        wide.current(false);
      }
    });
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
  if (!shown) {
    return (
      <IconButton
        icon="search"
        iconSize={appLook.isMono ? SEARCH_BUTTON_SIZE_MONO : SEARCH_BUTTON_SIZE}
        accessibilityLabel={t('Suchen')}
        onPress={() => search.onOpenChange(true)}
      />
    );
  }
  return (
    // Füllt den Platz, den der Kopf ihr gibt; das Feld wächst darin von rechts, aus der Lupe heraus
    <View style={styles.bar} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Animated.View
        style={[
          styles.barField,
          {
            width: anim.interpolate({ inputRange: [0, 1], outputRange: [BUTTON, width || BUTTON] }),
            // Der Knopf ragt 4 über die Kante (sichtbare Linie der Lupe auf der Kante), das Feld schließt bündig ab
            marginRight: anim.interpolate({ inputRange: [0, 1], outputRange: [-4, 0] }),
            opacity: anim.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.4, 1, 1] }),
          },
        ]}
        pointerEvents={open ? 'auto' : 'none'}
      >
        <SearchField
          inputRef={input}
          value={search.value}
          onChangeText={search.onChangeText}
          onClose={() => close.current()}
          onEscape={() => close.current()}
          placeholder={search.placeholder}
        />
      </Animated.View>
    </View>
  );
}

/** Tippfläche des Knopfs (`IconButton`), aus der das Feld aufgeht */
const BUTTON = 44;
/** Lupe im Kopf so groß wie im Suchfeld (`SEARCH_SIZE`): optisch so hoch wie das Listen-Icon daneben */
const SEARCH_BUTTON_SIZE = 12;
/** Mono: Lupe und Listen-Icon sind beide aus Phosphor und stehen gleich groß (22) */
const SEARCH_BUTTON_SIZE_MONO = 17;
