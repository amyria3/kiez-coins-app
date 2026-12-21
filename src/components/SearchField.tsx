import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { t } from '../data/texts';
import { appLook } from '../theme/look';
import { useFocusColor } from '../theme/signal';
import { themed, color, radius, space, stroke, text, groundStyle } from '../theme/tokens';
import { IconButton } from './IconButton';
import { phXml } from './icons/phosphor';

/**
 * Das eine Suchfeld der App (2026-12-08, Bestandsaufnahme Komponenten: vorher im Feed und im Teilen-Dialog je selbst
 * gebaut). Breite und Abstand nach außen gibt der Container vor.
 *
 * - `filled` (Standard): Suche im Kiez- und Überall-Feed unter dem Umschalter (Daria, 2026-11-13). Fläche wie der
 *   Umschalter darüber, Rand nur im aktiven Feld, Lupe vorn (Daria, 2026-11-13). Die Lupe kommt aus Phosphor, bis es
 *   ein eigenes Such-Icon gibt. Das Kreuz leert die Suche. Die Webseite liest dieselben Maße (`.suchfeld`).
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
      <SvgXml xml={phXml('magnifying-glass', color.text.secondary)} width={SEARCH_ICON} height={SEARCH_ICON} style={styles.icon} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={color.text.placeholder}
        selectionColor={accent}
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

const SEARCH_ICON = 18;
/**
 * Was das Feld neben dem Platzhalter braucht: Innenabstand links (12), Lupe (18), Abstand (8) und rechts so viel Luft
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
}));
