import { useRef, useState, type ReactNode } from 'react';
import { Alert, Platform, StyleSheet, TextInput, View } from 'react-native';

import { BEFORE_AFTER_TEXT_MAX } from '../../data/remote';
import { useStore } from '../../data/store';
import { t } from '../../data/texts';
import { themed, color, radius, space, stroke, text } from '../../theme/tokens';
import { useAccentColor, useFocusColor } from '../../theme/signal';
import { Button } from '../Button';
import { PhotoPicker, SwitchRow } from '../Form';
import { VeryPrivateSwitch } from './VeryPrivateSwitch';
import { CrosspostRow } from './CrosspostRow';
import { rememberMeCrosspostOff, type LivePlatform } from '../../data/crosspost';
import { useNudge } from '../Nudge';
import { useComposeContent, type ComposeContent } from './compose';
import { Text } from '../T';
import { useTagColor } from '../WithMentions';
import { MentionSuggestions, useMentionCandidates, useMentionField } from '../Mentions';

/** Fortschritt „1 Vorher, 2 Einstellungen, 3 Nachher“ (Schritt 2 hieß bis 2026-11-02 „Timer“) */
export function BeforeAfterSteps({ at }: { at: 0 | 1 | 2 }) {
  // Aktueller Schritt in der Akzentfarbe des Bereichs, unter „Privat“ gelb (Daria, 2026-11-15)
  const accent = useAccentColor();
  const names = ['Vorher', 'Einstellungen', 'Nachher'];
  return (
    <View
      style={styles.steps}
      accessible
      accessibilityLabel={t('Schritt {n} von 3: {name}', { n: at + 1, name: t(names[at]) })}
    >
      {names.map((name, i) => (
        <View key={name} style={[styles.stepWrap, i < names.length - 1 && styles.flex]}>
          <View style={styles.step}>
            <View style={[styles.stepDot, i === at && [styles.stepDotOn, { backgroundColor: accent, borderColor: accent }], i < at && styles.stepDotDone]}>
              <Text style={[styles.stepNumber, i === at && styles.stepNumberOn]}>{i + 1}</Text>
            </View>
            <Text style={[styles.stepName, i <= at && styles.stepNameOn]}>{t(name)}</Text>
          </View>
          {i < names.length - 1 ? <View style={styles.stepBar} /> : null}
        </View>
      ))}
    </View>
  );
}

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

/**
 * Schritt 1 von Vorher-Nachher im Erstellen-Blatt: Vorher-Foto, Überschrift, Erklärung.
 * „Vorher posten“ legt die Me-Challenge gleich offen an (Daria, 2026-11-09); danach geht es im Timer weiter
 * (Route `before-after/[id]`).
 */
export function useBeforeAfterStartForm(
  groupId: string | undefined,
  onStarted: (id: string) => void,
  shared?: ComposeContent,
  /** Modus „Privat“, nur ohne Gruppe (Daria, 27.10.2026) */
  isPrivate = false,
): { fields: ReactNode; button: ReactNode } {
  const { beforeAfter } = useStore();
  const own = useComposeContent();
  const { photo, setPhoto, title, setTitle, text: beforeText, setText: setBeforeText } = shared ?? own;
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  // Nur im Kiez, nicht in „Überall“ (Daria, 29.10.2026)
  const [localOnly, setLocalOnly] = useState(false);
  // „Sehr privat“ (Daria, 15.11.2026)
  const [veryPrivate, setVeryPrivate] = useState(false);
  // Weiterposten nach dem Nachher (Daria, 2026-11-16); nur öffentlich, ohne 5-km-Grenze, nicht „Sehr privat“
  const [crosspostOff, setCrosspostOff] = useState<LivePlatform[]>([]);
  const canCrosspost = !groupId && !isPrivate && !localOnly && !veryPrivate;
  const titleField = useNudge();
  // Foto oder Überschrift, mindestens eins (Daria, 2026-11-16)
  const missingBoth = !photo && !title.trim();
  // Text aus einem anderen Formular kann länger sein als die Me-Challenge erlaubt
  const textTooLong = beforeText.length > BEFORE_AFTER_TEXT_MAX;

  const save = async () => {
    if (missingBoth || textTooLong) {
      setShowErrors(true);
      return;
    }
    setBusy(true);
    try {
      const id = await beforeAfter.start({ groupId, title, beforeText, photo, private: isPrivate, localOnly: !groupId && !isPrivate && localOnly, veryPrivate });
      if (canCrosspost) await rememberMeCrosspostOff(id, crosspostOff);
      onStarted(id);
    } catch (error) {
      Alert.alert('Vorher nicht gespeichert', (error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const fields = (
    <>
      <Text style={styles.hint}>
        Halte fest, wie Du etwas reparierst, umbaust, verschönerst oder eine neue, nützliche Gewohnheit übst. Dokumentiere zuerst mit einem Foto den Stand „vorher“.
      </Text>
      <BeforeAfterSteps at={0} />
      <PhotoPicker
        photo={photo}
        error={showErrors && missingBoth}
        hint={showErrors && missingBoth ? 'Bitte ein Vorher-Foto oder eine Überschrift hinzufügen.' : 'So sieht es jetzt aus.'}
        onChange={setPhoto}
        title={{
          value: title,
          onChange: setTitle,
          nudge: titleField,
        }}
      />
      <TagTextField
        label="Beschreibung"
        tag="#vorher"
        value={beforeText}
        onChangeText={setBeforeText}
        placeholder="Was ist die Aufgabe oder die Ausgangslage? Erkläre kurz, worin die Me-Challenge besteht."
        tooLong={showErrors && textTooLong}
        mentions={isPrivate ? false : { groupId }}
      />
      {!groupId && !isPrivate ? (
        <SwitchRow
          label="Auf einen Umkreis von 5 km begrenzen"
          description="Dann sehen den Beitrag nur Menschen in Deinem Kiez, nicht in „Überall“. Wer den Link bekommt, kann ihn trotzdem öffnen."
          value={localOnly}
          onValueChange={setLocalOnly}
        />
      ) : null}
      <VeryPrivateSwitch value={veryPrivate} onChange={setVeryPrivate} />
      {canCrosspost ? (
        <CrosspostRow
          off={crosspostOff}
          onChange={setCrosspostOff}
          caption="Geht mit dem Nachher weiter, nicht schon jetzt. Abwählen gilt nur für diesen Post."
        />
      ) : null}
    </>
  );

  const button = (
    <Button
      busy={busy}
      label={busy ? 'Wird gepostet …' : 'Vorher posten'}
      onPress={save}
      disabled={busy}
    />
  );

  return { fields, button };
}

const styles = themed(() => StyleSheet.create({
  flex: { flex: 1 },
  hint: { ...text.hint, color: color.text.secondary },
  steps: { flexDirection: 'row', alignItems: 'center' },
  stepWrap: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  step: { flexDirection: 'row', alignItems: 'center', gap: space[6] },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: stroke.thin,
    borderColor: color.line.hairline,
  },
  stepDotOn: { backgroundColor: color.accent.primary, borderColor: color.accent.primary },
  stepDotDone: { backgroundColor: color.bg.surface, borderColor: color.bg.surface },
  stepNumber: { ...text.tag, color: color.text.secondary },
  stepNumberOn: { color: color.text.onAccent },
  stepName: { ...text.small, color: color.text.secondary },
  stepNameOn: { color: color.text.primary },
  stepBar: { flex: 1, height: stroke.thin, backgroundColor: color.line.hairline, marginRight: space[8] },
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
