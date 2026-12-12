import { StyleSheet, View } from 'react-native';

import {
  RIDDLE_ANSWER_MAX,
  RIDDLE_ANSWERS_MAX,
  RIDDLE_QUESTION_MAX,
  riddleProblem,
  variantCoveredBy,
  type RiddleDraft,
} from '../../data/riddle';
import { t } from '../../data/texts';
import type { ImageSource } from '../../data/types';
import { color, space, text, themed } from '../../theme/tokens';
import { AddSlot } from '../AddSlot';
import { IconButton } from '../IconButton';
import { FieldGroup } from '../Content';
import { PhotoPicker, TextField } from '../Form';
import { Text } from '../T';

/**
 * Frage, Lösung und weitere Schreibweisen eines Rätsels (Daria, 10.12.2026). Seit 12.12.2026 ist das Rätsel eine
 * eigene Art im Umschalter oben („Text, Rätsel, Bild …“), kein Schalter mehr unter Bild und Text. Im Feed sehen alle
 * nur die Frage; die Belohnung (Bild, Text oder beides) erst nach der richtigen Lösung. Groß und klein, Umlaute,
 * Akzente und Satzzeichen vergleicht der Server ohnehin gleich (riddle.ts), Varianten sind für andere Wörter oder eine
 * andere Satzstellung. Eine Variante, die schon zählt, sagt das selbst.
 */
export function RiddleFields({
  value,
  onChange,
  showErrors,
}: {
  value: RiddleDraft;
  onChange: (update: (d: RiddleDraft) => RiddleDraft) => void;
  showErrors: boolean;
}) {
  const problem = showErrors ? riddleProblem({ ...value, on: true }) : undefined;
  const set = (patch: Partial<RiddleDraft>) => onChange((d) => ({ ...d, ...patch }));
  const setVariant = (index: number, next: string) =>
    onChange((d) => ({ ...d, variants: d.variants.map((v, i) => (i === index ? next : v)) }));
  const removeVariant = (index: number) => onChange((d) => ({ ...d, variants: d.variants.filter((_, i) => i !== index) }));
  return (
    <>
      <TextField
        label="Frage"
        placeholder="Was soll man erraten?"
        value={value.question}
        onChangeText={(question) => set({ question })}
        maxLength={RIDDLE_QUESTION_MAX}
        multiline
        required
        error={problem === 'question' ? t('Gib eine Frage ein.') : undefined}
      />
      <TextField
        label="Lösung"
        placeholder="Ein Wort oder ein kurzer Satz"
        value={value.answer}
        onChangeText={(answer) => set({ answer })}
        maxLength={RIDDLE_ANSWER_MAX}
        autoCapitalize="none"
        autoCorrect={false}
        required
        error={problem === 'answer' ? t('Gib die Lösung ein.') : undefined}
        helperText="Groß- und Kleinschreibung, Umlaute, Akzente und Satzzeichen spielen keine Rolle."
      />
      {value.variants.map((variant, index) => (
        <View key={index} style={styles.variant}>
          <View style={styles.variantField}>
            <TextField
              label="Auch richtig"
              placeholder="Andere Schreibweise oder Satzstellung"
              value={variant}
              onChangeText={(next) => setVariant(index, next)}
              maxLength={RIDDLE_ANSWER_MAX}
              autoCapitalize="none"
              autoCorrect={false}
              helperText={variantCoveredBy(value, index) ? t('Zählt schon als richtig, diese Variante braucht es nicht.') : undefined}
            />
          </View>
          <IconButton icon="close" accessibilityLabel={t('Variante entfernen')} onPress={() => removeVariant(index)} style={styles.remove} />
        </View>
      ))}
      {value.variants.length < RIDDLE_ANSWERS_MAX - 1 ? (
        // Erklärung unter dem Feld, nicht darin: Das gestrichelte Feld ist nur der Knopf (Daria, 10.12.2026). Abstand und
        // Schrift wie der Hinweis unter einem Eingabefeld (Form.tsx, `field`, `helper`)
        <View style={styles.add}>
          <AddSlot label="Variante hinzufügen" onPress={() => onChange((d) => ({ ...d, variants: [...d.variants, ''] }))} />
          <Text style={styles.addHint}>Für eine andere Schreibweise oder Satzstellung, die auch richtig sein soll.</Text>
        </View>
      ) : null}
    </>
  );
}

/** Höchstlänge des Belohnungstexts; so lang wie der Text unter einem Bild (`TagTextField`, 500) */
export const RIDDLE_REWARD_MAX = 500;

/**
 * Belohnung eines Rätsels (Daria, 12.12.2026: „Belohnungstext oder ein Belohnungsbild festlegen, also eine Art
 * Belohnungspost“): Bild, Text oder beides. Gespeichert wird sie wie ein Bild- oder Textpost und liegt nach dem
 * Veröffentlichen in `riddles`, lesbar nur für Autor:in und Lösende. Sie erscheint dort, wo gelöst wurde: Der Post
 * öffnet sich mit der Belohnung.
 */
export function RiddleReward({
  photo,
  onPhotoChange,
  text: rewardText,
  onTextChange,
  showErrors,
}: {
  photo?: ImageSource;
  onPhotoChange: (photo?: ImageSource) => void;
  text: string;
  onTextChange: (text: string) => void;
  showErrors: boolean;
}) {
  const missing = showErrors && !photo && !rewardText.trim();
  return (
    <FieldGroup label="Belohnung">
      <Text style={styles.hint}>Das bekommt, wer die richtige Lösung schreibt: ein Bild, ein Text oder beides.</Text>
      {/* Fehlt beides, sagt es die Fläche des Fotos wie beim Bild („Bitte ein Foto hinzufügen.“) */}
      <PhotoPicker
        photo={photo}
        error={missing}
        hint={missing ? 'Füge ein Bild oder einen Text als Belohnung hinzu.' : 'Bild als Belohnung'}
        onChange={onPhotoChange}
      />
      <TextField
        label="Belohnungstext"
        placeholder="Was bekommt, wer richtig rät?"
        value={rewardText}
        onChangeText={onTextChange}
        maxLength={RIDDLE_REWARD_MAX}
        multiline
      />
    </FieldGroup>
  );
}

const styles = themed(() => StyleSheet.create({
  variant: { flexDirection: 'row', alignItems: 'flex-start', gap: space[8] },
  variantField: { flex: 1 },
  // Mittig zum Feld: so weit unten wie die Beschriftung des Felds samt Abstand (Form.tsx, `field`, `fieldLabel`);
  // Feld und Knopf sind beide rund 44 hoch
  hint: { ...text.hint, color: color.text.secondary },
  add: { gap: space[2] },
  addHint: { ...text.caption, color: color.text.secondary },
  remove: { marginTop: (text.caption.lineHeight ?? 15) + space[2] },
}));
