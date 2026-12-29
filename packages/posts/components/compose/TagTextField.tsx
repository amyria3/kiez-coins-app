import { useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { Text } from '@kiezcoins/ui/components/T';
import { useFocusColor } from '@kiezcoins/ui/theme/signal';
import { themed, color, radius, space, stroke, text } from '@kiezcoins/ui/theme/tokens';
import { MentionSuggestions, useMentionCandidates, useMentionField } from '../Mentions';
import { useTagColor } from '../WithMentions';

/** Höchstlänge je Erklärung (ohne #vorher/#nachher) */
export const BEFORE_AFTER_TEXT_MAX = 240;

/**
 * Erklärung mit fester Marke vorn (#vorher, #nachher oder #InDiesemMoment). Die Marke gehört nicht zum gespeicherten Text.
 * Me-Challenge: #vorher und #nachher setzt die Datenbank beim Posten davor.
 * We-Challenge (#vorher, #nachher, `data/weChallenge.ts`) und Bild (#InDiesemMoment): Die App setzt sie beim Anzeigen davor.
 * Höchstens 240 Zeichen, sofern `maxLength` nichts anderes sagt.
 */
export function TagTextField({
  label,
  tag,
  value,
  onChangeText,
  placeholder,
  tooLong,
  maxLength = BEFORE_AFTER_TEXT_MAX,
  mentions: mentionScope,
}: {
  label: string;
  tag: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  /** Zu langer Text (aus einem anderen Formular übernommen): Rand und Zähler in der Fehlerfarbe */
  tooLong?: boolean;
  maxLength?: number;
  /** Wen das Feld mit @ vorschlägt: in einer Gruppe nur ihre Mitglieder, `false` keine (Post nur für mich, Rundgang) */
  mentions?: { groupId?: string; first?: string[] } | false;
}) {
  const [focused, setFocused] = useState(false);
  const accent = useFocusColor();
  const tagColor = useTagColor();
  const inputRef = useRef<TextInput>(null);
  const candidates = useMentionCandidates(mentionScope === false ? { off: true } : mentionScope);
  const mentions = useMentionField(value, onChangeText, candidates);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{t(label)}</Text>
      <View
        style={[styles.box, focused && styles.boxFocused, { borderColor: tooLong ? color.accent.error : focused ? accent : color.text.secondary }]}
        onTouchEnd={() => inputRef.current?.focus()}
      >
        <Text style={[styles.tag, { color: tagColor(tag) }]} noTranslate>
          {tag}
        </Text>
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={mentions.input.onChangeText}
          selection={mentions.input.selection}
          onSelectionChange={mentions.input.onSelectionChange}
          maxLength={maxLength}
          multiline
          scrollEnabled={false}
          placeholder={placeholder ? t(placeholder) : undefined}
          placeholderTextColor={color.text.placeholder}
          selectionColor={accent}
          accessibilityLabel={t('{label}, beginnt mit {tag}', { label: t(label), tag })}
          onFocus={() => {
            setFocused(true);
            mentions.input.onFocus();
          }}
          onBlur={() => {
            setFocused(false);
            mentions.input.onBlur();
          }}
          style={[styles.input, Platform.OS === 'web' ? styles.inputWeb : null]}
        />
      </View>
      <MentionSuggestions
        suggestions={mentions.suggestions}
        onPick={(user) => {
          mentions.pick(user);
          inputRef.current?.focus();
        }}
      />
      <View style={styles.help}>
        <Text style={[styles.helpText, tooLong ? { color: color.accent.error } : null]}>{`${value.length} / ${maxLength}`}</Text>
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  field: { gap: space[6] },
  label: { ...text.caption, color: color.text.secondary },
  box: {
    minHeight: 88,
    borderWidth: stroke.thin,
    borderRadius: radius.sm,
    paddingHorizontal: space[12],
    paddingTop: space[12],
    paddingBottom: space[8],
    gap: space[2],
  },
  // Aktives Feld mit kräftigerem Rand, Inhalt bleibt an seinem Platz
  boxFocused: {
    borderWidth: stroke.focus,
    paddingHorizontal: space[12] - (stroke.focus - stroke.thin),
    paddingTop: space[12] - (stroke.focus - stroke.thin),
    paddingBottom: space[8] - (stroke.focus - stroke.thin),
  },
  // Marke in der Schrift der Texte über dem Bild und in Lila, wie im Feed (Daria, 2026-11-08 und 2026-11-09)
  tag: { ...text.photoLabel, color: color.accent.primary },
  input: { ...text.body, color: color.text.primary, padding: 0, minHeight: 40, textAlignVertical: 'top' },
  inputWeb: { outlineStyle: 'none' } as object,
  help: { flexDirection: 'row', justifyContent: 'flex-end', gap: space[8] },
  helpText: { ...text.caption, color: color.text.secondary, fontVariant: ['tabular-nums'] },
}));
