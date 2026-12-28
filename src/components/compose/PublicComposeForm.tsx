import { useState, type ReactNode } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';

import type { LivePlatform } from '../../data/crosspost';
import { useStore } from '../../data/store';
import type { ExtraPhoto, ImageSource, PhotoText, PlacedSticker } from '../../data/types';
import { Button } from '@kiezcoins/ui/components/Button';
import { PhotoTextOnPhoto } from '../PhotoText';
import { useStickerTool } from '../sticker/useStickerTool';
import { ExtraPhotos, PhotoPicker } from '../PhotoFields';
import { Text } from '@kiezcoins/ui/components/T';
import { SheetEditor, pagesText } from '../TextSheets';
import { PHOTO_TAG } from '../WithMentions';
import { TagTextField } from './BeforeAfterForm';
import { VeryPrivateSwitch } from './VeryPrivateSwitch';
import { CrosspostRow } from './CrosspostRow';
import { ShowcaseGroupRow } from './ShowcaseGroupRow';
import { nothingToSave } from '@kiezcoins/ui/components/Nudge';
import { useComposeContent, type ComposeContent } from './compose';
import { RiddleFields, RiddleReward } from './RiddleFields';
import { useVideoSlots } from './videoSlots';
import { videoParam } from '../../data/video';
import { emptyRiddle, rewardOf, riddleInput, riddleProblem, type RiddleDraft } from '../../data/riddle';
import { themed, color, text } from '@kiezcoins/ui/theme/tokens';

const uriOf = (photo?: ImageSource) =>
  typeof photo === 'object' && photo && 'uri' in photo && typeof photo.uri === 'string' ? photo.uri : undefined;

/**
 * Schritt 1 einer öffentlichen Challenge oder eines Bilds im Blatt über dem Feed: Fotos, Titel, Beschreibung.
 * Den Typ wählt der Schalter oben im Blatt (ComposeSheet).
 * „Weiter“ öffnet Schritt 2 (Ort, Coins, Zeitraum) wie bisher, dort führt „Zurück“ wieder ins Blatt.
 */
export function usePublicComposeForm(
  onSaved: () => void,
  type: 'individual' | 'photo',
  shared?: ComposeContent,
  /** Modus „Privat“: nur Bild, nur für Dich sichtbar (Daria, 27.10.2026) */
  isPrivate = false,
  /** Post nur mit Text: Blätter statt Foto (Daria, 07.11.2026) */
  textOnly = false,
  /** Aus dem Reiter „Kiez“: nur im Kiez, nicht in „Überall“. Der Reiter bestimmt das Publikum (Daria, 01.12.2026) */
  localOnly = false,
  /**
   * Rätsel (Daria, 12.12.2026): eigene Art im Umschalter. Frage, Lösung und Belohnung; die Belohnung ist ein Bild mit
   * Text darunter oder, ohne Bild, ein Text auf einem Blatt.
   */
  riddleMode = false,
): { fields: ReactNode; buttons: ReactNode } {
  const router = useRouter();
  const { saveDraft } = useStore();
  const own = useComposeContent();
  const { photo, setPhoto, title, setTitle, text, setText } = shared ?? own;
  // Im Blatt über dem Feed geteilt, damit ein Wechsel von Privat, Kiez oder Art nichts verliert (Daria, 07.11.2026)
  const [ownExtras, setOwnExtras] = useState<ExtraPhoto[]>([]);
  const extraPhotos = shared?.extras ?? ownExtras;
  const setExtras = shared?.setExtras ?? setOwnExtras;
  const extras = extraPhotos.map((e) => e.photo);
  // Bis zu zwei Videos als Slides (Maria Arkadieff, 2026-12-22), nicht im Rätsel
  const videoSlots = useVideoSlots(photo, extras);
  // Nur Bild: Text auf dem Foto (Daria, 29.10.2026)
  const [ownPhotoText, setOwnPhotoText] = useState<PhotoText | undefined>();
  const photoText = shared?.setPhotoText ? shared.photoText : ownPhotoText;
  const setPhotoText = shared?.setPhotoText ?? setOwnPhotoText;
  const withPhotoText = type === 'photo' && photoText?.text.trim() ? photoText : undefined;
  // Nur Bild: eigene Sticker auf dem Foto (Maria Arkadieff, 10.12.2026)
  const [ownStickers, setOwnStickers] = useState<PlacedSticker[]>([]);
  const stickers = shared?.setStickers ? (shared.stickers ?? []) : ownStickers;
  const setStickers = shared?.setStickers ?? setOwnStickers;
  // Auch auf dem ersten Blatt eines Texts (Maria Arkadieff, 21.12.2026)
  const withStickers = type === 'photo' && stickers.length ? stickers : undefined;
  const stickerTool = useStickerTool(stickers, setStickers);
  const [ownPages, setOwnPages] = useState<string[]>(['']);
  const pages = shared?.pages ?? ownPages;
  const setPages = shared?.setPages ?? setOwnPages;
  const [ownFont, setOwnFont] = useState<string>('inter');
  const sheetFont = shared?.sheetFont ?? ownFont;
  const setSheetFont = shared?.setSheetFont ?? setOwnFont;
  // Weiterposten: für diesen Post abgewählte Plattformen (Daria, 13.11.2026)
  const [crosspostOff, setCrosspostOff] = useState<LivePlatform[]>([]);
  // „Sehr privat“ (Daria, 15.11.2026): kein Teilen, kein Weiterposten
  const [veryPrivate, setVeryPrivate] = useState(false);
  const veryPrivateParam = veryPrivate ? { sehrprivat: '1' } : {};
  const audienceParam = { ...veryPrivateParam, ...(localOnly && !isPrivate ? { nurkiez: '1' } : {}) };
  // Rätsel: im Blatt über dem Feed geteilt, damit ein Wechsel zu Bild oder Text und zurück nichts verliert
  const [ownRiddle, setOwnRiddle] = useState<RiddleDraft>(emptyRiddle);
  const riddleState = shared?.riddle ?? ownRiddle;
  const setRiddle = shared?.setRiddle ?? setOwnRiddle;
  const isChallenge = type !== 'photo';
  const riddle = riddleMode ? { ...riddleState, on: true } : emptyRiddle();
  const riddleParam = riddleInput(riddle) ? { raetsel: JSON.stringify(riddleInput(riddle)) } : {};
  // Belohnung: Blatt mit Schrift und Stickern oder Bild mit Stickern und Text darunter (Daria, 12.12.2026)
  const reward = rewardOf(riddle, photo, text);
  const missingReward = riddleMode && reward.missing;
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const missingPhoto = !photo;
  const missingText = !pagesText(pages);
  // Nur Bild: Titel freiwillig (Daria, 06.11.2026)
  const missingTitle = isChallenge && !title.trim();
  const hasContent = riddleMode
    ? !!riddle.question.trim() || !!riddle.answer.trim() || !!riddle.questionPhoto || !reward.missing
    : textOnly
      ? !!title.trim() || !missingText
      : !!photo || extras.length > 0 || !!title.trim() || !!text.trim();

  const next = () => {
    if (riddleProblem(riddle) || missingReward) {
      setShowErrors(true);
      return;
    }
    if (riddleMode) {
      // Kein Titel: Über der Frage steht „Rätsel“, und ein Titel wäre für alle sichtbar
      router.push({
        pathname: '/challenge/create/step-2',
        params: {
          from: 'feed',
          type: 'photo',
          title: '',
          ...(reward.kind === 'photo'
            ? { text, photo: uriOf(photo) ?? '' }
            : { seiten: JSON.stringify(reward.pages), schrift: reward.sheetFont }),
          ...(reward.stickers ? { sticker: JSON.stringify(reward.stickers) } : {}),
          ...audienceParam,
          ...riddleParam,
        },
      });
      return;
    }
    if (textOnly) {
      if (missingText) {
        setShowErrors(true);
        return;
      }
      router.push({
        pathname: isPrivate ? '/challenge/create/preview' : '/challenge/create/step-2',
        params: {
          from: 'feed',
          type: 'photo',
          title,
          seiten: JSON.stringify(pages),
          schrift: sheetFont,
          ...(withStickers ? { sticker: JSON.stringify(withStickers) } : {}),
          ...(isPrivate ? { privat: '1' } : {}),
          ...audienceParam,
          ...riddleParam,
        },
      });
      return;
    }
    if (missingPhoto || missingTitle) {
      setShowErrors(true);
      return;
    }
    const extraUris = extras.map(uriOf).filter(Boolean);
    // Privates Bild: kein Ort, kein Zeitraum, gleich zur Vorschau (Daria, 30.10.2026)
    router.push({
      pathname: type === 'photo' && isPrivate ? '/challenge/create/preview' : '/challenge/create/step-2',
      params: {
        from: 'feed',
        type,
        title,
        text,
        photo: uriOf(photo) ?? '',
        ...(isPrivate ? { privat: '1' } : {}),
        ...audienceParam,
        ...(extraUris.length ? { extras: JSON.stringify(extraUris) } : {}),
        ...(videoParam([photo, ...extras]) ? { videos: videoParam([photo, ...extras]) } : {}),
        ...(withPhotoText ? { bildtext: JSON.stringify(withPhotoText) } : {}),
        ...(withStickers ? { sticker: JSON.stringify(withStickers) } : {}),
        ...(crosspostOff.length && !isPrivate && !veryPrivate ? { ohne: JSON.stringify(crosspostOff) } : {}),
        ...riddleParam,
      },
    });
  };

  const save = async () => {
    setBusy(true);
    try {
      await saveDraft(
        undefined,
        riddleMode
          ? reward.kind === 'photo'
            ? { type: 'photo', title: '', text, location: '', photo, stickers: reward.stickers, private: false, riddle: riddleInput(riddle), ...(veryPrivate ? { veryPrivate } : {}) }
            : { type: 'photo', title: '', text: '', location: '', pages: reward.pages, sheetFont: reward.sheetFont, stickers: reward.stickers, private: false, riddle: riddleInput(riddle), ...(veryPrivate ? { veryPrivate } : {}) }
          : textOnly
          ? { type: 'photo', title, text: '', location: '', pages, sheetFont, stickers: withStickers, private: isPrivate, riddle: riddleInput(riddle), ...(veryPrivate ? { veryPrivate } : {}) }
          : { type, title, text, location: '', photo, extras: extraPhotos.map((e) => ({ photo: e.photo })), private: isPrivate, photoText: withPhotoText, stickers: withStickers, riddle: riddleInput(riddle), ...(veryPrivate ? { veryPrivate } : {}) },
      );
      onSaved();
    } catch (error) {
      Alert.alert('Entwurf nicht gespeichert', (error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const fields = riddleMode ? (
    <>
      <Text style={styles.hint}>Zuerst sehen alle nur Deine Frage. Wer die richtige Lösung in die Kommentare schreibt, bekommt Deine Belohnung.</Text>
      <RiddleFields value={riddle} onChange={setRiddle} showErrors={showErrors} />
      <RiddleReward value={riddle} onChange={setRiddle} photo={photo} onPhotoChange={setPhoto} text={text} onTextChange={setText} showErrors={showErrors} />
      <VeryPrivateSwitch value={veryPrivate} onChange={setVeryPrivate} />
      {/* Kein Weiterposten: Draußen gäbe es nur die Frage, ohne Weg zur Lösung */}
      {veryPrivate ? null : <ShowcaseGroupRow />}
    </>
  ) : textOnly ? (
    <>
      <Text style={styles.hint}>Hier ist nichts zu tun, nur Dein Text. Ist ein Blatt voll, geht es auf dem nächsten weiter.</Text>
      <SheetEditor
        title={title}
        onTitleChange={setTitle}
        pages={pages}
        onPagesChange={setPages}
        fontKey={sheetFont}
        onFontChange={setSheetFont}
        mentions={isPrivate ? false : undefined}
        onSticker={stickerTool.onSticker}
        stickerLayer={stickerTool.layer}
      />
      {stickerTool.chooser}
      {showErrors && missingText ? <Text style={styles.error}>Schreib etwas auf das Blatt.</Text> : null}
      <VeryPrivateSwitch value={veryPrivate} onChange={setVeryPrivate} />
    </>
  ) : (
    <>
      {isChallenge ? (
        // Ohne Info-Icon (Daria, 30.10.2026)
        <Text style={styles.hint}>Dokumentiere die Ausgangslage mit einem Foto und poste die Challenge im Kiez.</Text>
      ) : (
        <Text style={styles.hint}>Hier ist nichts zu tun, nur ein schönes Bild.</Text>
      )}
      <PhotoPicker
        photo={photo}
        error={showErrors && missingPhoto}
        hint={showErrors && missingPhoto ? 'Bitte ein Foto hinzufügen.' : isChallenge ? 'Zeige, wo geholfen werden soll.' : isPrivate ? 'Halte fest, was Dir gefällt.' : 'Zeige Deinem Kiez, was Dir gefällt.'}
        onChange={setPhoto}
        title={{ value: title, onChange: setTitle, optional: !isChallenge, error: showErrors && missingTitle ? 'Gib einen Titel ein.' : undefined }}
        // Nur Bild: Text direkt auf dem Foto (Daria, 30.10.2026)
        overlay={
          isChallenge ? undefined : (
            <>
              <PhotoTextOnPhoto value={photoText} onChange={setPhotoText} />
              {stickerTool.layer}
            </>
          )
        }
        onSticker={isChallenge ? undefined : stickerTool.onSticker}
        video={!isChallenge && videoSlots.main}
      />
      {stickerTool.chooser}
      {!isChallenge && photo ? <Text style={styles.hint}>Tippe aufs Foto, um Text darauf zu schreiben. Ziehe ihn mit dem Finger an seinen Platz.</Text> : null}
      {photo ? (
        <ExtraPhotos
          photos={extras}
          video={!isChallenge && videoSlots.more}
          onAdd={(p) => setExtras((all) => [...all, { photo: p }].slice(0, 2))}
          onRemove={(index) => setExtras((all) => all.filter((_, i) => i !== index))}
        />
      ) : null}
      {/* We-Challenge: Die Beschreibung ist das Vorher (Daria, 27.10.2026) */}
      {isChallenge ? (
        <TagTextField label="Beschreibung" tag="#vorher" placeholder="Was ist hier zu tun?" value={text} onChangeText={setText} maxLength={500} mentions={isPrivate ? false : undefined} />
      ) : (
        <TagTextField label="Dein Text" tag={PHOTO_TAG} value={text} onChangeText={setText} maxLength={500} mentions={isPrivate ? false : undefined} />
      )}
      {/* Weiterposten auf andere Plattformen, nur öffentliche Posts (Daria, 05.11.2026), je Plattform abwählbar (13.11.2026) */}
      <VeryPrivateSwitch value={veryPrivate} onChange={setVeryPrivate} />
      {isPrivate || veryPrivate ? null : <ShowcaseGroupRow />}
      {isPrivate || veryPrivate ? null : <CrosspostRow off={crosspostOff} onChange={setCrosspostOff} />}
    </>
  );

  const buttons = (
    <>
      <Button label="Weiter" onPress={next} />
      <Button
        busy={busy}
        label={busy ? 'Wird gespeichert …' : 'Als Entwurf speichern'}
        variant="ghost"
        onPress={save}
        disabled={busy || !hasContent}
        whyDisabled={() =>
          !busy &&
          nothingToSave(
            riddleMode
              ? 'Um den Entwurf zu speichern, schreib eine Frage oder füge eine Belohnung hinzu.'
              : textOnly ? 'Um den Entwurf zu speichern, schreib etwas auf das Blatt.' : 'Um den Entwurf zu speichern, füge ein Foto hinzu oder gib einen Titel ein.',
            onSaved,
          )
        }
      />
    </>
  );

  return { fields, buttons };
}

const styles = themed(() => StyleSheet.create({
  hint: { ...text.hint, color: color.text.secondary },
  error: { ...text.hint, color: color.accent.error },
}));
