import { useEffect, useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { ExtraPhotos, PhotoCaptions, PhotoPicker } from '../../../components/PhotoFields';
import { setCaption, withoutCaption } from '../../../data/captions';
import { TagTextField } from '../../../components/compose/BeforeAfterForm';
import { VeryPrivateSwitch } from '../../../components/compose/VeryPrivateSwitch';
import { PHOTO_TAG } from '../../../components/WithMentions';
import { TypeSwitch } from '../../../components/compose/TypeSwitch';
import { RiddleFields, RiddleReward } from '../../../components/compose/RiddleFields';
import { useVideoSlots } from '../../../components/compose/videoSlots';
import { rewardDraftOf, rewardOf, riddleDraftOf, riddleInput, riddleProblem, type RiddleDraft } from '../../../data/riddle';
import { PhotoTextOnPhoto } from '../../../components/PhotoText';
import { useStickerTool } from '../../../components/sticker/useStickerTool';
import { Text } from '@kiezcoins/ui/components/T';
import { SheetEditor, pagesText } from '../../../components/TextSheets';
import { themed, color, text } from '@kiezcoins/ui/theme/tokens';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { hasContent, useDraft, useSaveDraft, type Draft } from './_layout';
import { nothingToSave } from '@kiezcoins/ui/components/Nudge';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import type { ImageSource } from '../../../data/types';
import { useLook } from '@kiezcoins/ui/theme/look';

/** Entwürfe aus „Deine Challenges“: Challenge oder Bild. Vorher-Nachher hat einen eigenen Ablauf. */
const TYPES = [
  { key: 'individual', label: 'We-Challenge' },
  { key: 'photo', label: 'Bild' },
] as const;

/** Route `challenge/create/step-1`. Figma: `challenge/create/step-1`. */
export default function CreateStep1() {
  const [draft] = useDraft();
  // Rätsel-Entwurf: dasselbe Formular wie im Erstellen-Blatt, sonst wären Frage und Lösung nicht zu sehen
  return draft.riddle ? <RiddleStep1 /> : <PostStep1 />;
}

/** Rätsel aus dem Entwurf zurück ins Formular: Frage, Lösungen, Gestaltung und Belohnung */
function riddleFormOf(d: Draft): RiddleDraft {
  const r = d.riddle;
  const image = r?.image ?? undefined;
  return {
    ...riddleDraftOf(r && { question: r.question, answers: r.answers, font: r.font, stickers: r.stickers, image: image?.photo, imagePath: image?.path }),
    // Bild an der Frage, noch nicht hochgeladen
    ...(image?.photo && !image.path ? { questionKind: 'photo' as const, questionPhoto: image.photo } : {}),
    ...rewardDraftOf({ image: d.photo, pages: d.pages, sheetFont: d.sheetFont, stickers: d.stickers }),
  };
}

/**
 * Formular zurück in den Entwurf. Belohnung als Blatt: kein Foto, als Bild: keine Blätter. Foto und Text der Belohnung
 * hält das Formular selbst, damit sie beim Hin- und Herschalten zwischen Text und Bild nicht verloren gehen.
 */
function withRiddleForm(d: Draft, form: RiddleDraft, reward: RewardContent, saved: { photo?: ImageSource; path?: string }): Draft {
  const r = rewardOf(form, reward.photo, reward.text);
  const riddle = riddleInput(form);
  return r.kind === 'photo'
    ? { ...d, type: 'photo', riddle, stickers: r.stickers, pages: undefined, sheetFont: undefined, photo: r.photo, imagePath: r.photo && r.photo === saved.photo ? saved.path : undefined, text: r.text }
    : { ...d, type: 'photo', riddle, stickers: r.stickers, pages: r.pages, sheetFont: r.sheetFont, photo: undefined, imagePath: undefined, extras: [], text: '' };
}

type RewardContent = { photo?: ImageSource; text: string };

/** Entwurf eines Rätsels (Daria, 12.12.2026): Weiter führt wie im Erstellen-Blatt zu Ort und Zeitraum. */
function RiddleStep1() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const [draft, setDraft] = useDraft();
  const [form, setForm] = useState<RiddleDraft>(() => ({ ...riddleFormOf(draft), on: true }));
  const [reward, setReward] = useState<RewardContent>(() => ({ photo: draft.photo, text: draft.text }));
  // Das gespeicherte Foto behält seinen Pfad, solange es nicht ersetzt wird
  const [saved] = useState(() => ({ photo: draft.photo, path: draft.imagePath }));
  const [showErrors, setShowErrors] = useState(false);
  const { save, busy } = useSaveDraft();
  useEffect(() => setDraft((d) => withRiddleForm(d, form, reward, saved)), [form, reward, saved, setDraft]);
  const missing = !!riddleProblem(form) || rewardOf(form, reward.photo, reward.text).missing;

  const next = () => {
    if (missing) {
      setShowErrors(true);
      return;
    }
    router.push('/challenge/create/step-2');
  };
  const close = () => {
    if (!hasContent(draft)) return goBack();
    Alert.alert('Als Entwurf speichern?', 'Du kannst das Rätsel später in „Meine Posts“ fertigstellen.', [
      { text: 'Abbrechen', style: 'cancel' },
      { text: 'Verwerfen', style: 'destructive', onPress: () => goBack() },
      { text: 'Speichern', onPress: save },
    ]);
  };

  return (
    <SubScreen
      title={draft.id ? 'Entwurf bearbeiten' : 'Rätsel posten'}
      subtitle="Schritt 1 von 2"
      navigation="close"
      onLeadingPress={close}
      actions={
        <>
          <Button label="Weiter" onPress={next} />
          <Button
            busy={busy}
            label={busy ? 'Wird gespeichert …' : 'Als Entwurf speichern'}
            variant="ghost"
            onPress={save}
            disabled={busy || !hasContent(draft)}
            whyDisabled={() => !busy && nothingToSave('Um den Entwurf zu speichern, schreib eine Frage oder füge eine Belohnung hinzu.', goBack, 'Nichts posten und zurück')}
          />
        </>
      }
    >
      <Text style={styles.hint}>Zuerst sehen alle nur Deine Frage. Wer die richtige Lösung in die Kommentare schreibt, bekommt Deine Belohnung.</Text>
      <RiddleFields value={form} onChange={setForm} showErrors={showErrors} />
      <RiddleReward
        value={form}
        onChange={setForm}
        photo={reward.photo}
        onPhotoChange={(photo) => setReward((r) => ({ ...r, photo }))}
        text={reward.text}
        onTextChange={(text) => setReward((r) => ({ ...r, text }))}
        showErrors={showErrors}
      />
      <VeryPrivateSwitch value={!!draft.veryPrivate} onChange={(veryPrivate) => setDraft((d) => ({ ...d, veryPrivate }))} />
    </SubScreen>
  );
}

function PostStep1() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const [draft, setDraft] = useDraft();
  const stickerTool = useStickerTool(draft.stickers, (stickers) => setDraft((d) => ({ ...d, stickers })));
  const [showErrors, setShowErrors] = useState(false);
  const { save, busy } = useSaveDraft();
  // We-Challenge und Bild sind immer wählbar (Daria, 27.10.2026), privat nur Bild
  const types = draft.private ? TYPES.filter((o) => o.key === 'photo') : TYPES;

  const isChallenge = draft.type !== 'photo';
  // Bis zu zwei Videos als Slides (Maria Arkadieff, 2026-12-22)
  const videoSlots = useVideoSlots(draft.photo, draft.extras.map((e) => e.photo));
  // Entwurf eines Posts nur mit Text: Blätter statt Foto (Daria, 07.11.2026)
  const isText = !isChallenge && !!draft.pages;
  const missingPhoto = isText ? !pagesText(draft.pages ?? []) : !draft.photo;
  // Nur Bild: Titel freiwillig (Daria, 06.11.2026)
  const missingTitle = isChallenge && !draft.title.trim();

  const next = () => {
    if (missingPhoto || missingTitle) {
      setShowErrors(true);
      return;
    }
    // Privates Bild: kein Ort, kein Zeitraum, gleich zur Vorschau (Daria, 30.10.2026)
    router.push(draft.private && draft.type === 'photo' ? '/challenge/create/preview' : '/challenge/create/step-2');
  };

  // Schließen mit Eingaben: als Entwurf behalten oder verwerfen
  const close = () => {
    if (!hasContent(draft)) return goBack();
    Alert.alert('Als Entwurf speichern?', 'Du kannst die Challenge später in „Meine Posts“ fertigstellen.', [
      { text: 'Abbrechen', style: 'cancel' },
      { text: 'Verwerfen', style: 'destructive', onPress: () => goBack() },
      { text: 'Speichern', onPress: save },
    ]);
  };

  const buttons = (
    <>
      <Button label="Weiter" onPress={next} />
      <Button
        busy={busy}
        label={busy ? 'Wird gespeichert …' : 'Als Entwurf speichern'}
        variant="ghost"
        onPress={save}
        disabled={busy || !hasContent(draft)}
        whyDisabled={() => !busy && nothingToSave('Um den Entwurf zu speichern, schreib etwas auf das Blatt.', goBack, 'Nichts posten und zurück')}
      />
    </>
  );

  if (isText) {
    return (
      <SubScreen title={draft.id ? 'Entwurf bearbeiten' : 'Text posten'} subtitle="Schritt 1 von 2" navigation="close" onLeadingPress={close} actions={buttons}>
        <Text style={styles.hint}>Hier ist nichts zu tun, nur Dein Text. Ist ein Blatt voll, geht es auf dem nächsten weiter.</Text>
        <SheetEditor
          title={draft.title}
          onTitleChange={(title) => setDraft((d) => ({ ...d, title }))}
          pages={draft.pages ?? ['']}
          onPagesChange={(pages) => setDraft((d) => ({ ...d, pages }))}
          fontKey={draft.sheetFont}
          onFontChange={(sheetFont) => setDraft((d) => ({ ...d, sheetFont }))}
          mentions={draft.private ? false : undefined}
          // Sticker aufs erste Blatt wie beim Rätsel (Maria Arkadieff, 21.12.2026)
          onSticker={stickerTool.onSticker}
          stickerLayer={stickerTool.layer}
        />
        {stickerTool.chooser}
        {showErrors && missingPhoto ? <Text style={styles.error}>Schreib etwas auf das Blatt.</Text> : null}
        <VeryPrivateSwitch value={!!draft.veryPrivate} onChange={(veryPrivate) => setDraft((d) => ({ ...d, veryPrivate }))} />
      </SubScreen>
    );
  }

  return (
    <SubScreen
      title={draft.id ? 'Entwurf bearbeiten' : isChallenge ? 'Challenge erstellen' : 'Bild posten'}
      subtitle="Schritt 1 von 2"
      navigation="close"
      onLeadingPress={close}
      actions={
        <>
          <Button label="Weiter" onPress={next} />
          <Button busy={busy}
            label={busy ? 'Wird gespeichert …' : 'Als Entwurf speichern'}
            variant="ghost"
            onPress={save}
            disabled={busy || !hasContent(draft)}
            whyDisabled={() => !busy && nothingToSave('Um den Entwurf zu speichern, füge ein Foto hinzu oder gib einen Titel ein.', goBack, 'Nichts posten und zurück')}
          />
        </>
      }
    >
      {/* Challenge oder nur ein Bild (Daria, 22.10.2026). Ein Bild hat keine Coins und lässt sich nicht annehmen. */}
      {types.length > 1 ? <TypeSwitch
        options={types}
        value={draft.type}
        onChange={(type) => setDraft((d) => ({ ...d, type, bountyAmount: type === 'individual' ? d.bountyAmount : undefined, edensteine: type === 'individual' ? d.edensteine : undefined }))}
      /> : null}
      {isChallenge ? (
        // Ohne Info-Icon (Daria, 30.10.2026)
        <Text style={styles.hint}>Dokumentiere die Ausgangslage mit einem Foto und poste die Challenge im Kiez.</Text>
      ) : (
        <Text style={styles.hint}>Hier ist nichts zu tun, nur ein schönes Bild.</Text>
      )}
      <PhotoPicker
        photo={draft.photo}
        error={showErrors && missingPhoto}
        hint={showErrors && missingPhoto ? 'Bitte ein Foto hinzufügen.' : isChallenge ? 'Zeige, wo geholfen werden soll.' : 'Zeige Deinem Kiez, was Dir gefällt.'}
        onChange={(photo) => setDraft((d) => ({ ...d, photo, imagePath: undefined }))}
        title={{
          value: draft.title,
          onChange: (title) => setDraft((d) => ({ ...d, title })),
          optional: !isChallenge,
          error: showErrors && missingTitle ? 'Gib einen Titel ein.' : undefined,
        }}
        // Nur Bild: Text direkt auf dem Foto (Daria, 30.10.2026)
        overlay={
          isChallenge ? undefined : (
            <>
              <PhotoTextOnPhoto value={draft.photoText} onChange={(photoText) => setDraft((d) => ({ ...d, photoText }))} />
              {stickerTool.layer}
            </>
          )
        }
        // Nur Bild: eigene Sticker (Maria Arkadieff, 10.12.2026)
        onSticker={isChallenge ? undefined : stickerTool.onSticker}
        video={!isChallenge && videoSlots.main}
      />
      {stickerTool.chooser}
      {draft.photo ? (
        <ExtraPhotos
          photos={draft.extras.map((e) => e.photo)}
          video={!isChallenge && videoSlots.more}
          onAdd={(photo) => setDraft((d) => ({ ...d, extras: [...d.extras, { photo }].slice(0, 2) }))}
          onRemove={(index) => setDraft((d) => ({ ...d, extras: d.extras.filter((_, i) => i !== index), captions: withoutCaption(d.captions, index + 1) }))}
        />
      ) : null}
      {!isChallenge && draft.photo ? <Text style={styles.photoTextHint}>Tippe aufs Foto, um Text darauf zu schreiben. Ziehe ihn mit dem Finger an seinen Platz.</Text> : null}
      {/* Nur Bild mit 2 bis 3 Fotos: Bildunterschrift je Foto (Maria Arkadieff, 2026-12-23) */}
      {!isChallenge && draft.photo ? (
        <PhotoCaptions
          photos={[draft.photo, ...draft.extras.map((e) => e.photo)]}
          captions={draft.captions}
          onChange={(index, value) => setDraft((d) => ({ ...d, captions: setCaption(d.captions, index, value) }))}
        />
      ) : null}
      {/* We-Challenge: Die Beschreibung ist das Vorher (Daria, 27.10.2026). Bild: #InDiesemMoment */}
      <TagTextField
        label={isChallenge ? 'Beschreibung' : 'Dein Text'}
        tag={isChallenge ? '#vorher' : PHOTO_TAG}
        placeholder={isChallenge ? 'Was ist hier zu tun?' : undefined}
        value={draft.text}
        onChangeText={(text) => setDraft((d) => ({ ...d, text }))}
        maxLength={500}
        mentions={draft.private ? false : undefined}
      />
      <VeryPrivateSwitch value={!!draft.veryPrivate} onChange={(veryPrivate) => setDraft((d) => ({ ...d, veryPrivate }))} />
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  photoTextHint: { ...text.hint, color: color.text.secondary },
  hint: { ...text.hint, color: color.text.secondary },
  error: { ...text.hint, color: color.accent.error },
}));
