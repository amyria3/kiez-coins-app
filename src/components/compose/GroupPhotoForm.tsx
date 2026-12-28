import { useState, type ReactNode } from 'react';
import { Alert, StyleSheet } from 'react-native';

import { useStore } from '../../data/store';
import type { Challenge, ExtraPhoto, PlacedSticker } from '../../data/types';
import { themed, color, text } from '@kiezcoins/ui/theme/tokens';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup } from '@kiezcoins/ui/components/Form';
import { ExtraPhotos, PhotoCaptions, PhotoPicker } from '../PhotoFields';
import { captionsFor, setCaption, withoutCaption } from '../../data/captions';
import { celebratePost } from '../HeartBurst';
import { explain } from '@kiezcoins/ui/components/Nudge';
import { Text } from '@kiezcoins/ui/components/T';
import { SheetEditor, pagesText } from '../TextSheets';
import { PHOTO_TAG } from '../WithMentions';
import { TagTextField } from './BeforeAfterForm';
import { useComposeContent, type ComposeContent } from './compose';
import { draftPhoto, GroupDraftButton } from './GroupTaskForm';
import { useGroupPlace } from './GroupPlaceField';
import { VeryPrivateSwitch } from './VeryPrivateSwitch';
import { RiddleFields, RiddleReward } from './RiddleFields';
import { useStickerTool } from '../sticker/useStickerTool';
import { useVideoSlots } from './videoSlots';
import { emptyRiddle, rewardDraftOf, rewardOf, riddleDraftOf, riddleInput, riddleProblem, type RiddleDraft } from '../../data/riddle';

const durations = [
  { days: 1, label: '1 Tag' },
  { days: 3, label: '3 Tage' },
  { days: 7, label: '1 Woche' },
  { days: 30, label: '1 Monat' },
];

/**
 * Bild in einer Gruppe (Daria, 27.10.2026): ein schönes Bild ohne Aufgabe, ohne Edensteine. Einen Ort gibt es nur in
 * öffentlichen Gruppen (Daria, 12.11.2026, GroupPlaceField).
 * Nur die Mitglieder der Gruppe sehen es (Policy „Challenges lesen“).
 * Lässt sich als Entwurf speichern; mit `draft` bearbeitet das Formular einen Entwurf (Daria, 30.10.2026).
 */
export function useGroupPhotoForm(
  groupId: string | undefined,
  onCreated: (id: string) => void,
  shared: ComposeContent | undefined,
  onSaved: () => void,
  draft?: Challenge,
  /** Post nur mit Text: Blätter statt Foto (Daria, 07.11.2026) */
  textOnly = false,
  /** Knopf im Dialog „Noch nichts zu speichern“, je nachdem, wohin onSaved führt */
  leaveLabel?: string,
  /** Rätsel (Daria, 12.12.2026): Frage, Lösung, Belohnung (Bild, Text oder beides), siehe usePublicComposeForm */
  riddleMode = false,
): { fields: ReactNode; button: ReactNode } {
  const { groups, groupApi, saveDraft, publishDraft } = useStore();
  const group = groups.find((g) => g.id === groupId);
  const own = useComposeContent();
  const { photo, setPhoto, title, setTitle, text: body, setText: setBody } = shared ?? own;
  // Zusatzfotos eines Entwurfs behalten ihren Pfad
  // Im Blatt über dem Feed geteilt (Daria, 07.11.2026); ein Entwurf hält sie selbst
  const [ownExtras, setOwnExtras] = useState<ExtraPhoto[]>(draft?.type === 'photo' ? (draft.extraImages ?? []) : []);
  const extras = (!draft && shared?.extras) || ownExtras;
  const setExtras = (!draft && shared?.setExtras) || setOwnExtras;
  // Bildunterschrift je Foto (Maria Arkadieff, 2026-12-23)
  const [captions, setCaptions] = useState<string[] | undefined>(draft?.type === 'photo' ? draft.photoCaptions : undefined);
  const slideCount = (photo ? 1 : 0) + extras.length;
  const captionList = captionsFor(captions, slideCount);
  const captionField = captionList.length || draft?.photoCaptions?.length ? { photoCaptions: captionList } : {};
  // Bis zu zwei Videos als Slides (Maria Arkadieff, 2026-12-22)
  const videoSlots = useVideoSlots(photo, extras.map((e) => e.photo));
  // Eigene Sticker auf dem Foto oder dem ersten Blatt wie im Kiez (Maria Arkadieff, 21.12.2026); ein Entwurf hält sie selbst
  const [ownStickers, setOwnStickers] = useState<PlacedSticker[]>(draft?.type === 'photo' && !draft.riddle ? (draft.stickers ?? []) : []);
  const stickers = !draft && shared?.setStickers ? (shared.stickers ?? []) : ownStickers;
  const setStickers = (!draft && shared?.setStickers) || setOwnStickers;
  const stickerTool = useStickerTool(stickers, setStickers);
  const withStickers = (textOnly || photo) && stickers.length ? stickers : undefined;
  const [days, setDays] = useState(7);
  // „Sehr privat“ (Daria, 15.11.2026)
  const [veryPrivate, setVeryPrivate] = useState(!!draft?.veryPrivate);
  const place = useGroupPlace(groupId, draft);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState<'publish' | 'save' | undefined>();
  const [ownPages, setOwnPages] = useState<string[]>(draft?.pages ?? ['']);
  const pages = (!draft && shared?.pages) || ownPages;
  const setPages = (!draft && shared?.setPages) || setOwnPages;
  const [ownFont, setOwnFont] = useState<string>(draft?.sheetFont ?? 'inter');
  const sheetFont = (!draft && shared?.sheetFont) || ownFont;
  const setSheetFont = (!draft && shared?.setSheetFont) || setOwnFont;
  // Rätsel (Daria, 10.12.2026); ein Entwurf hält es selbst
  const [ownRiddle, setOwnRiddle] = useState<RiddleDraft>(() => (draft?.riddle ? { ...riddleDraftOf(draft.riddle), ...rewardDraftOf(draft) } : emptyRiddle()));
  const riddleState = (!draft && shared?.riddle) || ownRiddle;
  const setRiddle = (!draft && shared?.setRiddle) || setOwnRiddle;
  const riddle = riddleMode ? { ...riddleState, on: true } : emptyRiddle();
  const riddleField = riddleMode ? { riddle: riddleInput(riddle) } : {};
  // Belohnung: Blatt mit Schrift und Stickern oder Bild mit Stickern und Text darunter (Daria, 12.12.2026)
  const reward = rewardOf(riddle, photo, body);
  const missingReward = riddleMode && reward.missing;
  const missingPhoto = riddleMode ? missingReward : textOnly ? !pagesText(pages) : !photo;
  const hasContent = riddleMode
    ? !!riddle.question.trim() || !!riddle.answer.trim() || !!riddle.questionPhoto || !reward.missing
    : textOnly
      ? !!title.trim() || !!pagesText(pages)
      : !!photo || extras.length > 0 || !!title.trim() || !!body.trim();

  // „Sehr privat“ nur mitschicken, wenn an oder beim Entwurf geändert
  const veryPrivateField = veryPrivate || draft?.veryPrivate ? { veryPrivate } : {};
  const input = () =>
    riddleMode
      ? reward.kind === 'photo'
        ? { groupId, type: 'photo' as const, title: '', text: body, location: place.location, coords: place.coords, ...draftPhoto(photo, draft), stickers: reward.stickers ?? null, ...veryPrivateField, ...riddleField }
        : { groupId, type: 'photo' as const, title: '', text: '', location: place.location, coords: place.coords, pages: reward.pages, sheetFont: reward.sheetFont, stickers: reward.stickers ?? null, ...veryPrivateField, ...riddleField }
      : textOnly
      ? { groupId, type: 'photo' as const, title, text: '', location: place.location, coords: place.coords, pages, sheetFont, stickers: withStickers ?? null, ...veryPrivateField, ...riddleField }
      : { groupId, type: 'photo' as const, title, text: body, location: place.location, coords: place.coords, extras, ...draftPhoto(photo, draft), ...captionField, stickers: withStickers ?? null, ...veryPrivateField, ...riddleField };

  const publish = async () => {
    if (!group) return;
    // Titel freiwillig (Daria, 06.11.2026)
    if (missingPhoto || riddleProblem(riddle)) {
      setShowErrors(true);
      return;
    }
    setBusy('publish');
    try {
      const deadline = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
      const id = draft
        ? await publishDraft(draft.id, input(), deadline)
        : riddleMode
          ? photo
            ? await groupApi.createTask({ groupId: group.id, type: 'photo', title: '', text: body, deadline, photo, stickers: reward.stickers, location: place.location, coords: place.coords, veryPrivate, riddle: riddleInput(riddle) })
            : await groupApi.createTask({ groupId: group.id, type: 'photo', title: '', text: '', deadline, pages: reward.pages, sheetFont: reward.sheetFont, stickers: reward.stickers, location: place.location, coords: place.coords, veryPrivate, riddle: riddleInput(riddle) })
          : textOnly
          ? await groupApi.createTask({ groupId: group.id, type: 'photo', title, text: '', deadline, pages, sheetFont, stickers: withStickers, location: place.location, coords: place.coords, veryPrivate, riddle: riddleInput(riddle) })
          : await groupApi.createTask({ groupId: group.id, type: 'photo', title, text: body, deadline, photo, extras, ...captionField, stickers: withStickers, location: place.location, coords: place.coords, veryPrivate, riddle: riddleInput(riddle) });
      celebratePost();
      onCreated(id);
    } catch (error) {
      Alert.alert(riddleMode ? 'Rätsel nicht gepostet' : textOnly ? 'Text nicht gepostet' : 'Bild nicht gepostet', (error as Error).message);
    } finally {
      setBusy(undefined);
    }
  };

  const save = async () => {
    if (!group) return;
    setBusy('save');
    try {
      await saveDraft(draft?.id, input());
      onSaved();
    } catch (error) {
      Alert.alert('Entwurf nicht gespeichert', (error as Error).message);
    } finally {
      setBusy(undefined);
    }
  };

  const period = (
    <FieldGroup label="Zeitraum">
      <ChipGroup>
        {durations.map((d) => (
          <Chip key={d.days} label={d.label} selected={days === d.days} onPress={() => setDays(d.days)} />
        ))}
      </ChipGroup>
    </FieldGroup>
  );

  const fields = riddleMode ? (
    <>
      <Text style={styles.hint}>Zuerst sieht Eure Gruppe nur Deine Frage. Wer die richtige Lösung in die Kommentare schreibt, bekommt Deine Belohnung.</Text>
      <RiddleFields value={riddle} onChange={setRiddle} showErrors={showErrors} />
      <RiddleReward value={riddle} onChange={setRiddle} photo={photo} onPhotoChange={setPhoto} text={body} onTextChange={setBody} showErrors={showErrors} />
      <VeryPrivateSwitch value={veryPrivate} onChange={setVeryPrivate} />
      {place.field}
      {period}
    </>
  ) : textOnly ? (
    <>
      <Text style={styles.hint}>Hier ist nichts zu tun, nur Dein Text für Eure Gruppe.</Text>
      <SheetEditor
        title={title}
        onTitleChange={setTitle}
        pages={pages}
        onPagesChange={setPages}
        fontKey={sheetFont}
        onFontChange={setSheetFont}
        mentions={{ groupId }}
        onSticker={stickerTool.onSticker}
        stickerLayer={stickerTool.layer}
      />
      {stickerTool.chooser}
      {showErrors && missingPhoto ? <Text style={styles.error}>Schreib etwas auf das Blatt.</Text> : null}
      <VeryPrivateSwitch value={veryPrivate} onChange={setVeryPrivate} />
      {place.field}
      {period}
    </>
  ) : (
    <>
      <Text style={styles.hint}>Hier ist nichts zu tun, nur ein schönes Bild für Eure Gruppe.</Text>
      <PhotoPicker
        photo={photo}
        error={showErrors && missingPhoto}
        hint={showErrors && missingPhoto ? 'Bitte ein Foto hinzufügen.' : 'Zeige Deiner Gruppe, was Dir gefällt.'}
        onChange={setPhoto}
        title={{ value: title, onChange: setTitle, optional: true }}
        overlay={stickerTool.layer}
        onSticker={stickerTool.onSticker}
        video={videoSlots.main}
      />
      {stickerTool.chooser}
      {photo ? (
        <ExtraPhotos
          photos={extras.map((e) => e.photo)}
          video={videoSlots.more}
          onAdd={(p) => setExtras((all) => [...all, { photo: p }].slice(0, 2))}
          onRemove={(index) => {
            setExtras((all) => all.filter((_, i) => i !== index));
            setCaptions((all) => withoutCaption(all, index + 1));
          }}
        />
      ) : null}
      {photo ? (
        <PhotoCaptions
          photos={[photo, ...extras.map((e) => e.photo)]}
          captions={captions}
          onChange={(index, value) => setCaptions((all) => setCaption(all, index, value))}
        />
      ) : null}
      {/* Wie beim Bild im Kiez: #InDiesemMoment fest vorn (Daria, 07.11.2026) */}
      <TagTextField label="Dein Text" tag={PHOTO_TAG} value={body} onChangeText={setBody} maxLength={500} mentions={{ groupId }} />
      <VeryPrivateSwitch value={veryPrivate} onChange={setVeryPrivate} />
      {place.field}
      {period}
    </>
  );

  const button = (
    <>
      <Button
        busy={busy === 'publish'}
        label={busy === 'publish' ? 'Wird gepostet …' : riddleMode ? 'Rätsel posten' : textOnly ? 'Text posten' : 'Bild posten'}
        onPress={publish}
        disabled={!!busy || !group}
        whyDisabled={() =>
          busy ? undefined : explain('Gruppe nicht gefunden', 'Diese Gruppe gibt es nicht mehr, oder Du bist nicht mehr dabei.')
        }
      />
      <GroupDraftButton busy={busy === 'save'} disabled={!!busy || !group || !hasContent} onPress={save} onLeave={onSaved} leaveLabel={leaveLabel} />
    </>
  );

  return { fields, button };
}

const styles = themed(() => StyleSheet.create({
  hint: { ...text.hint, color: color.text.secondary },
  error: { ...text.hint, color: color.accent.error },
}));
