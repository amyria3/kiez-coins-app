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
import { useFeature } from '../../data/unlock';
import { color, space, text, themed } from '../../theme/tokens';
import { AddSlot } from '../AddSlot';
import { IconButton } from '../IconButton';
import { SwitchRow, TextField } from '../Form';
import { Text } from '../T';

/**
 * Schalter „Als Rätsel posten“ beim Bild und beim Text (Daria, 10.12.2026). Eingeschaltet erscheinen darunter Frage,
 * Lösung und weitere Schreibweisen. Im Feed sehen alle nur die Frage; Foto, Text und Blätter erst nach der richtigen
 * Lösung. Groß und klein, Umlaute, Akzente und Satzzeichen vergleicht der Server ohnehin gleich (riddle.ts), Varianten
 * sind für andere Wörter oder eine andere Satzstellung. Eine Variante, die schon zählt, sagt das selbst.
 */
export function RiddleSwitch({
  value,
  onChange,
  showErrors,
  groupId,
}: {
  value: RiddleDraft;
  onChange: (update: (d: RiddleDraft) => RiddleDraft) => void;
  showErrors: boolean;
  /** Freischaltung in Gruppen (public.gruppen_feature) */
  groupId?: string;
}) {
  const enabled = useFeature('raetsel', groupId);
  if (!enabled) return null;
  const problem = showErrors ? riddleProblem(value) : undefined;
  const set = (patch: Partial<RiddleDraft>) => onChange((d) => ({ ...d, ...patch }));
  const setVariant = (index: number, next: string) =>
    onChange((d) => ({ ...d, variants: d.variants.map((v, i) => (i === index ? next : v)) }));
  const removeVariant = (index: number) => onChange((d) => ({ ...d, variants: d.variants.filter((_, i) => i !== index) }));
  return (
    <SwitchRow
      label="Als Rätsel posten"
      description="Zu sehen ist erst nur Deine Frage. Foto und Text erscheinen, sobald jemand die richtige Lösung eingibt."
      value={value.on}
      onValueChange={(on) => set({ on })}
    >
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
          <Text style={styles.addHint}>{t('Für eine andere Schreibweise oder Satzstellung, die auch richtig sein soll.')}</Text>
        </View>
      ) : null}
    </SwitchRow>
  );
}

const styles = themed(() => StyleSheet.create({
  variant: { flexDirection: 'row', alignItems: 'flex-start', gap: space[8] },
  variantField: { flex: 1 },
  // Mittig zum Feld: so weit unten wie die Beschriftung des Felds samt Abstand (Form.tsx, `field`, `fieldLabel`);
  // Feld und Knopf sind beide rund 44 hoch
  add: { gap: space[2] },
  addHint: { ...text.caption, color: color.text.secondary },
  remove: { marginTop: (text.caption.lineHeight ?? 15) + space[2] },
}));
