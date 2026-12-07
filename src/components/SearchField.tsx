import { useState } from 'react';
import { StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { t } from '../data/texts';
import { appLook } from '../theme/look';
import { useFocusColor } from '../theme/signal';
import { themed, color, radius, space, stroke, text, groundStyle } from '../theme/tokens';
import { IconButton } from './IconButton';
import { phXml } from './icons/phosphor';

const SEARCH_ICON = 18;

/**
 * Das eine Suchfeld der App (2026-12-08, Komponentenprüfung: vorher eigene Felder im Feed, im Teilen-Dialog, beim
 * Einladen in die Gruppe und auf der Textseite). Aussehen aus der Schaufenstersuche im Feed (Daria, 2026-11-13 und
 * 2026-11-28): Fläche, Rand nur im aktiven Feld, Lupe vorn, Kreuz zum Leeren, sobald etwas drinsteht. Die Lupe kommt
 * aus Phosphor, bis es ein eigenes Such-Icon gibt. Abstände außen legt die Seite mit `style` fest.
 *
 * `placeholder` und `accessibilityLabel` werden hier übersetzt. Ohne `onClear` leert das Kreuz das Feld.
 */
export function SearchField({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  onClear,
  onFocusChange,
  autoFocus,
  style,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  /** Wenn der Platzhalter allein nicht sagt, was gesucht wird, zum Beispiel „Freunde suchen“ zu „Suchen“ */
  accessibilityLabel?: string;
  onClear?: () => void;
  onFocusChange?: (focused: boolean) => void;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const [focused, setFocused] = useState(false);
  // Fokus wie in allen Eingabefeldern (useFocusColor), nicht die Akzentfarbe (Daria, 2026-11-13)
  const accent = useFocusColor();
  return (
    <View
      style={[
        styles.field,
        appLook.isMono && styles.fieldMono,
        focused && { borderColor: accent },
        appLook.isMono && focused && styles.fieldMonoFocused,
        style,
      ]}
    >
      <SvgXml xml={phXml('magnifying-glass', color.text.secondary)} width={SEARCH_ICON} height={SEARCH_ICON} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={t(placeholder)}
        placeholderTextColor={color.text.placeholder}
        selectionColor={accent}
        accessibilityLabel={t(accessibilityLabel ?? placeholder)}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus={autoFocus}
        onFocus={() => {
          setFocused(true);
          onFocusChange?.(true);
        }}
        onBlur={() => {
          setFocused(false);
          onFocusChange?.(false);
        }}
        style={styles.input}
      />
      {value ? (
        <IconButton icon="close" iconSize={16} accessibilityLabel={t('Suche leeren')} onPress={onClear ?? (() => onChangeText(''))} />
      ) : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  field: {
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
  fieldMono: {
    backgroundColor: color.bg.screen,
    ...groundStyle,
    borderWidth: stroke.thin,
    borderColor: color.text.primary,
    paddingLeft: space[12] - stroke.thin,
    paddingRight: space[4] - stroke.thin,
  },
  fieldMonoFocused: {
    borderWidth: stroke.focus,
    paddingLeft: space[12] - stroke.focus,
    paddingRight: space[4] - stroke.focus,
  },
  input: { ...text.body, flex: 1, color: color.text.primary, paddingVertical: space[8] },
}));
