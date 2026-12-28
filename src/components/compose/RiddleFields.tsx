import { StyleSheet, View } from 'react-native';

import {
  RIDDLE_ANSWER_MAX,
  RIDDLE_ANSWERS_MAX,
  RIDDLE_QUESTION_MAX,
  rewardOf,
  riddleProblem,
  variantCoveredBy,
  type RiddleDraft,
} from '../../data/riddle';
import { t } from '@kiezcoins/sprache/texts';
import type { ImageSource } from '../../data/types';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { AddSlot } from '../AddSlot';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup, TextField } from '@kiezcoins/ui/components/Form';
import { PhotoPicker } from '../PhotoFields';
import { SheetEditor } from '../TextSheets';
import { useStickerTool } from '../sticker/useStickerTool';
import { PAGES_PER_POST } from '../../data/textParts';
import { Text } from '@kiezcoins/ui/components/T';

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
  const questionStickers = useStickerTool(value.stickers, (stickers) => set({ stickers }));
  const questionKind = value.questionKind ?? 'text';
  return (
    <>
      {/* Die Frage auf ihrem Blatt, wie später im Feed: Schrift, Größe, Ausrichtung und Sticker; oder mit Bild und der
          Frage darunter (Daria, 12.12.2026). Wahl wie bei der Belohnung. */}
      <FieldGroup label="Frage">
        <ChipGroup>
          <Chip label="Text" selected={questionKind === 'text'} onPress={() => set({ questionKind: 'text' })} />
          <Chip label="Bild" selected={questionKind === 'photo'} onPress={() => set({ questionKind: 'photo' })} />
        </ChipGroup>
        {questionKind === 'text' ? (
          <>
            <SheetEditor
              title=""
              onTitleChange={() => undefined}
              fixedTitle={t('Rätsel')}
              pages={[value.question]}
              onPagesChange={(pages) => set({ question: pages.join('').slice(0, RIDDLE_QUESTION_MAX) })}
              placeholder="Was soll man erraten?"
              fontKey={value.font ?? 'inter'}
              onFontChange={(font) => set({ font })}
              maxSheets={1}
              maxLength={RIDDLE_QUESTION_MAX}
              onSticker={questionStickers.onSticker}
              stickerLayer={questionStickers.layer}
            />
            {problem === 'question' ? <Text style={styles.error}>Gib eine Frage ein.</Text> : null}
          </>
        ) : (
          <>
            {/* Das Bild sehen alle, die den Post sehen; nur die Belohnung bleibt bis zur Lösung verborgen */}
            <PhotoPicker
              photo={value.questionPhoto}
              error={problem === 'questionPhoto'}
              hint={problem === 'questionPhoto' ? 'Füge ein Bild zur Frage hinzu.' : 'Bild zur Frage, für alle sichtbar'}
              onChange={(questionPhoto) => set({ questionPhoto })}
              overlay={questionStickers.layer}
              onSticker={questionStickers.onSticker}
            />
            <TextField
              label="Frage unter dem Bild"
              placeholder="Was soll man erraten?"
              value={value.question}
              onChangeText={(question) => set({ question })}
              maxLength={RIDDLE_QUESTION_MAX}
              multiline
              required
              error={problem === 'question' ? t('Gib eine Frage ein.') : undefined}
            />
          </>
        )}
        {questionStickers.chooser}
      </FieldGroup>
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
              helperText={variantCoveredBy(value, index) ? t('Diese Schreibweise zählt schon als richtig. Du brauchst keine eigene Variante dafür.') : undefined}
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
 * Belohnungspost“; „Custom-Text, vielleicht ein Bild, je nachdem, was ich will, wahrscheinlich eher Text, und dann die
 * Sticker draufpappen“). Wahl wie beim Posten: ein Blatt (Standard) mit Schrift und Stickern, oder ein Bild mit Stickern
 * und Text darunter. Nach dem Veröffentlichen liegt sie in `riddles`, lesbar nur für Autor:in und Lösende, und kommt
 * als Kommentar der Krabbe.
 */
export function RiddleReward({
  value,
  onChange,
  photo,
  onPhotoChange,
  text: rewardText,
  onTextChange,
  showErrors,
}: {
  value: RiddleDraft;
  onChange: (update: (d: RiddleDraft) => RiddleDraft) => void;
  photo?: ImageSource;
  onPhotoChange: (photo?: ImageSource) => void;
  text: string;
  onTextChange: (text: string) => void;
  showErrors: boolean;
}) {
  const set = (patch: Partial<RiddleDraft>) => onChange((d) => ({ ...d, ...patch }));
  const reward = rewardOf(value, photo, rewardText);
  const missing = showErrors && reward.missing;
  const stickers = useStickerTool(value.rewardStickers, (rewardStickers) => set({ rewardStickers }));
  return (
    <FieldGroup label="Belohnung">
      <Text style={styles.hint}>Das bekommt, wer die richtige Lösung schreibt.</Text>
      <ChipGroup>
        <Chip label="Text" selected={reward.kind === 'text'} onPress={() => set({ reward: 'text' })} />
        <Chip label="Bild" selected={reward.kind === 'photo'} onPress={() => set({ reward: 'photo' })} />
      </ChipGroup>
      {reward.kind === 'text' ? (
        <>
          <SheetEditor
            title=""
            onTitleChange={() => undefined}
            fixedTitle=""
            pages={reward.pages}
            onPagesChange={(rewardPages) => set({ rewardPages })}
            placeholder="Was bekommt, wer richtig rät?"
            fontKey={reward.sheetFont}
            onFontChange={(rewardFont) => set({ rewardFont })}
            maxSheets={PAGES_PER_POST}
            onSticker={stickers.onSticker}
            stickerLayer={stickers.layer}
          />
          {missing ? <Text style={styles.error}>Schreib etwas auf das Blatt.</Text> : null}
        </>
      ) : (
        <>
          {/* Fehlt das Bild, sagt es die Fläche des Fotos wie beim Bild */}
          <PhotoPicker
            photo={photo}
            error={missing}
            hint={missing ? 'Füge ein Bild als Belohnung hinzu.' : 'Bild als Belohnung'}
            onChange={onPhotoChange}
            overlay={stickers.layer}
            onSticker={stickers.onSticker}
          />
          <TextField
            label="Text unter dem Bild"
            placeholder="Was bekommt, wer richtig rät?"
            value={rewardText}
            onChangeText={onTextChange}
            maxLength={RIDDLE_REWARD_MAX}
            multiline
          />
        </>
      )}
      {stickers.chooser}
    </FieldGroup>
  );
}

const styles = themed(() => StyleSheet.create({
  variant: { flexDirection: 'row', alignItems: 'flex-start', gap: space[8] },
  variantField: { flex: 1 },
  // Mittig zum Feld: so weit unten wie die Beschriftung des Felds samt Abstand (Form.tsx, `field`, `fieldLabel`);
  // Feld und Knopf sind beide rund 44 hoch
  hint: { ...text.hint, color: color.text.secondary },
  error: { ...text.hint, color: color.accent.error },
  add: { gap: space[2] },
  addHint: { ...text.caption, color: color.text.secondary },
  remove: { marginTop: (text.caption.lineHeight ?? 15) + space[2] },
}));
