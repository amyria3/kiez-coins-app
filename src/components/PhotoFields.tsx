import { useRef, useState, type ReactNode } from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@kiezcoins/ui/components/T';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';

import type { ImageSource } from '../data/types';
import { MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS, posterOf, videoOf, withVideo } from '../data/video';
import { PHOTO_CAPTION_MAX } from '../data/captions';
import { videoPoster } from '../lib/videoPoster';
import { themed, color, radius, space, stroke, text, fields } from '@kiezcoins/ui/theme/tokens';
import { useFocusColor, useSpaceText } from '@kiezcoins/ui/theme/signal';
import { BlurView } from 'expo-blur';
import { nudgeStyles, useNextField, type Nudge } from '@kiezcoins/ui/components/Nudge';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { t } from '@kiezcoins/sprache/texts';
import { appLook } from '@kiezcoins/ui/theme/look';
import { formStyles, TextField } from '@kiezcoins/ui/components/Form';
import { DropRing, useImageDrop } from './ImageDrop';
import { usePhotoCrop } from './PhotoCropper';
import { PlayBadge } from './PlayBadge';
import { FEED_POST_MAX_WIDTH } from '@kiezcoins/ui/theme/layout';
type PhotoPickerProps = {
  photo?: ImageSource;
  /** Im Fehlerzustand steht hier die Fehlermeldung (Figma: „Bitte füge ein Foto hinzu.“) */
  hint: string;
  /** Pflichtfoto fehlt: Rand und Hinweis in der Fehlerfarbe, damit der Fehler sichtbar ist */
  error?: boolean;
  onChange: (photo: ImageSource) => void;
};

/** Seitenverhältnis eines Fotos im Feed: Karte so breit wie ein Post (ohne Rand) und 360 hoch (ChallengePost) */
export const POST_PHOTO_ASPECT = (FEED_POST_MAX_WIDTH - 2 * space[16]) / 360;

/** Figma „PhotoPicker“ (Empty, Filled). Öffnet Kamera oder Mediathek (expo-image-picker). */
/**
 * Kamera oder Mediathek öffnen und das gewählte Foto zurückgeben.
 * `square`: Zuschnitt auf ein Quadrat (Profilbild). `onRemove`: zusätzlich „Foto entfernen“ anbieten.
 * `video`: auch Videos anbieten (Videos in Posts, Maria Arkadieff, 2026-12-22). Ein Video kommt als Standbild mit
 * angehängtem Video zurück (`withVideo`), höchstens 120 Sekunden und 50 MB.
 */
export function choosePhoto(
  onPicked: (photo: ImageSource) => void,
  {
    square,
    onRemove,
    title = 'Foto hinzufügen',
    extra,
    video,
  }: {
    square?: boolean;
    onRemove?: () => void;
    title?: string;
    /** Weitere Wahl im Menü, z. B. „Ausschnitt ändern“ */
    extra?: { text: string; onPress: () => void };
    video?: boolean;
  } = {},
) {
  async function pick(source: 'camera' | 'library', kind: 'image' | 'video' | 'any' = 'image') {
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      if (!permission.canAskAgain) deniedHint(source);
      return;
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: kind === 'video' ? ['videos'] : kind === 'any' ? ['images', 'videos'] : ['images'],
      quality: 0.8,
      // Im Browser setzt `back` das Attribut capture="environment": So öffnet Android direkt die Rückkamera.
      ...(source === 'camera' ? { cameraType: ImagePicker.CameraType.back } : null),
      ...(square ? { allowsEditing: true, aspect: [1, 1] as [number, number] } : null),
      ...(kind === 'image'
        ? null
        : {
            videoMaxDuration: MAX_VIDEO_SECONDS,
            // iOS rechnet gewählte Videos auf 960 × 540 um (H.264, .mp4): So bleiben 120 Sekunden unter 50 MB.
            // Android und Browser rechnen nicht um, dort prüft `pickedVideo` die Größe.
            videoExportPreset: ImagePicker.VideoExportPreset.H264_960x540,
          }),
    };
    const result =
      source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;
    if (asset.type === 'video') {
      const picked = await pickedVideo(asset);
      if (picked) onPicked(picked);
      return;
    }
    onPicked({ uri: asset.uri });
  }
  // Web: Die Kamera-Option erscheint nur auf Touch-Geräten. Die Android-Fotoauswahl zeigt seit Android 14 keine Kamera mehr.
  const offersCamera =
    Platform.OS !== 'web' || (typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches);
  if (!offersCamera && !onRemove && !extra) {
    pick('library', video ? 'any' : 'image');
    return;
  }
  Alert.alert(title, undefined, [
    ...(offersCamera ? [{ text: 'Foto aufnehmen', onPress: () => pick('camera') }] : []),
    ...(offersCamera && video ? [{ text: 'Video aufnehmen', onPress: () => pick('camera', 'video') }] : []),
    video
      ? { text: 'Foto oder Video auswählen', onPress: () => pick('library', 'any') }
      : { text: 'Foto auswählen', onPress: () => pick('library') },
    ...(extra ? [extra] : []),
    ...(onRemove ? [{ text: 'Foto entfernen', style: 'destructive' as const, onPress: onRemove }] : []),
    { text: 'Abbrechen', style: 'cancel' as const },
  ]);
}

/**
 * Erlaubnis einmal abgelehnt: Das System fragt nicht mehr, der Knopf täte sonst nichts. Hinweis mit dem Weg in die
 * Einstellungen, wie bei „Gesicht zeigen“ (Generalprobe iOS, 2026-12-23).
 */
function deniedHint(source: 'camera' | 'library') {
  if (Platform.OS === 'web') return;
  Alert.alert(
    source === 'camera' ? t('Kamera nicht erlaubt') : t('Fotos nicht erlaubt'),
    source === 'camera'
      ? t('Du kannst die Kamera in den Einstellungen Deines Handys für KiezCoins erlauben.')
      : t('Du kannst den Zugriff auf Deine Fotos in den Einstellungen Deines Handys für KiezCoins erlauben.'),
    [
      { text: t('Abbrechen'), style: 'cancel' },
      { text: t('Einstellungen öffnen'), onPress: () => void Linking.openSettings() },
    ],
  );
}

/** Gewähltes Video prüfen und mit Standbild zurückgeben. Zu lang, zu groß oder unlesbar: Hinweis und `undefined`. */
async function pickedVideo(asset: ImagePicker.ImagePickerAsset): Promise<ImageSource | undefined> {
  // Im Browser liefert expo-image-picker die Länge in Sekunden, in der App in Millisekunden
  const seconds = asset.duration ? (Platform.OS === 'web' ? asset.duration : asset.duration / 1000) : undefined;
  if (seconds && seconds > MAX_VIDEO_SECONDS + 0.5) {
    Alert.alert(
      t('Video zu lang'),
      t('Ein Video darf höchstens {n} Sekunden lang sein. Deins ist {s} Sekunden lang. Kürze das Video in Deiner Fotos-App und wähle es noch einmal aus.', {
        n: MAX_VIDEO_SECONDS,
        s: Math.round(seconds),
      }),
    );
    return undefined;
  }
  const bytes = asset.fileSize ?? asset.file?.size;
  if (bytes && bytes > MAX_VIDEO_BYTES) {
    Alert.alert(
      t('Video zu groß'),
      t('Ein Video darf höchstens {n} MB groß sein. Deins hat {s} MB. Nimm es mit geringerer Auflösung auf oder kürz es.', {
        n: Math.round(MAX_VIDEO_BYTES / 1024 / 1024),
        s: Math.round(bytes / 1024 / 1024),
      }),
    );
    return undefined;
  }
  try {
    const poster = await videoPoster(asset.uri, seconds);
    return withVideo({ uri: poster.uri, width: poster.width, height: poster.height }, {
      uri: asset.uri,
      type: asset.mimeType ?? undefined,
      duration: seconds,
    });
  } catch (error) {
    Alert.alert(t('Video nicht lesbar'), `${t('Aus dem Video ließ sich kein Standbild machen.')} ${(error as Error).message}`);
    return undefined;
  }
}

/** Weitere Fotos als kleine Kacheln: antippen entfernt, „+“ fügt hinzu (bis `max`). */
export function ExtraPhotos({
  photos,
  max = 2,
  onAdd,
  onRemove,
  video,
}: {
  photos: ImageSource[];
  max?: number;
  onAdd: (photo: ImageSource) => void;
  onRemove: (index: number) => void;
  /** Auch ein Video anbieten (`choosePhoto`), solange der Post weniger als zwei hat */
  video?: boolean;
}) {
  const tone = useSpaceText();
  const accent = useFocusColor();
  // Browser: Bilder auf die „+“-Kachel ziehen füllt die freien Plätze (ImageDrop.tsx)
  const drop = useImageDrop((dropped) => dropped.slice(0, max - photos.length).forEach(onAdd));
  return (
    <View style={formStyles.field}>
      <Text style={formStyles.fieldLabel}>{video || photos.some((p) => videoOf(p)) ? t('Weitere Fotos oder Videos (optional, bis zu {max})', { max }) : t('Weitere Fotos (optional, bis zu {max})', { max })}</Text>
      <View style={styles.extraRow}>
        {photos.map((photo, i) => (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={videoOf(photo) ? t('Video {i} entfernen', { i: i + 2 }) : t('Foto {i} entfernen', { i: i + 2 })}
            onPress={() => onRemove(i)}
            style={styles.extraTile}
          >
            <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" />
            {videoOf(photo) ? <PlayBadge size={28} /> : null}
            <View style={styles.extraRemove}>
              <Icon name="close" size={12} color={color.text.primary} />
            </View>
          </Pressable>
        ))}
        {photos.length < max ? (
          <Pressable
            ref={drop.dropRef}
            accessibilityRole="button"
            accessibilityLabel={t('Weiteres Foto hinzufügen')}
            onPress={() => choosePhoto(onAdd, { video })}
            style={[
              styles.extraTile,
              styles.extraAdd,
              { borderColor: tone.secondary },
              drop.dragging ? [styles.photoPickerPressed, { borderColor: accent }] : null,
            ]}
          >
            <Icon name="plus" size={18} color={tone.secondary} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Bildunterschrift je Foto (Maria Arkadieff, 2026-12-23): ab zwei Fotos eine Zeile je Foto, links das Foto klein
 * daneben, damit klar ist, welche Unterschrift wohin gehört. Optional; die Ansicht zeigt sie unter dem Foto.
 */
export function PhotoCaptions({
  photos,
  captions,
  onChange,
}: {
  /** Alle Fotos in ihrer Reihenfolge: Hauptfoto, dann die weiteren */
  photos: ImageSource[];
  captions?: string[];
  onChange: (index: number, value: string) => void;
}) {
  // Das kleine Foto ist so hoch wie das Feld daneben, in jeder Schriftgröße
  const [fieldHeight, setFieldHeight] = useState(0);
  if (photos.length < 2) return null;
  return (
    <View style={styles.captionList}>
      {photos.map((photo, i) => (
        <View key={i} style={styles.captionRow}>
          <View style={[styles.captionThumb, fieldHeight ? { width: fieldHeight, height: fieldHeight } : null]}>
            <Image source={posterOf(photo)} style={StyleSheet.absoluteFill} contentFit="cover" />
          </View>
          <View style={styles.flexFill}>
            <TextField
              label={t('Bildunterschrift zu Foto {i} (optional)', { i: i + 1 })}
              value={captions?.[i] ?? ''}
              onChangeText={(value) => onChange(i, value)}
              onLayout={i ? undefined : (e) => setFieldHeight(Math.round(e.nativeEvent.layout.height))}
              maxLength={PHOTO_CAPTION_MAX}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Titel direkt auf dem Foto, wie später im Feed (Daria, 22.10.2026): Glasfläche unten im Bild.
 * Tippen ins Feld schreibt den Titel, Tippen aufs Bild daneben wählt das Foto.
 */
export type PhotoTitle = {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  nudge?: Nudge;
  maxLength?: number;
  /** Nur Bild: Titel ist freiwillig (Daria, 06.11.2026) */
  optional?: boolean;
};

/** Blur im Browser: unscharf wird nur, was hinter dem Element liegt (Daria, 30.10.2026) */
const webBlur = Platform.OS === 'web' ? ({ backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' } as object) : {};

/** Eine Zeile Titel (`text.cardTitle`) */
const TITLE_LINE = text.cardTitle.lineHeight;

export function PhotoPicker({
  photo,
  hint,
  error,
  onChange,
  title,
  overlay,
  onSticker,
  video,
}: PhotoPickerProps & {
  /** Auch ein Video anbieten (Videos in Posts, Maria Arkadieff, 2026-12-22) */
  video?: boolean;
  title?: PhotoTitle;
  /** Ebene über dem Foto, z. B. Text direkt auf dem Foto (`PhotoTextOnPhoto`). Fängt Tippen aufs Foto ab. */
  overlay?: ReactNode;
  /** Eigene Sticker: runder Knopf links neben der Kamera, öffnet die Kollektionen (Maria Arkadieff, 2026-12-10) */
  onSticker?: () => void;
}) {
  const tone = useSpaceText();
  // Ausschnitt über „Ausschnitt ändern“ im Menü des Fotos, im Format einer Feed-Karte (Daria, 01.12.2026)
  const crop = usePhotoCrop(onChange, POST_PHOTO_ASPECT);
  // Ein Video wird nicht zugeschnitten, sein Standbild folgt dem Video
  const choose = () =>
    choosePhoto(crop.picked, {
      title: photo ? (videoOf(photo) ? t('Video ändern') : t('Foto ändern')) : undefined,
      extra: videoOf(photo) ? undefined : crop.cropOption(photo),
      video,
    });
  const [focused, setFocused] = useState(false);
  // Höhe des Titels folgt dem Text (Daria, 30.10.2026); im Browser wäre das Feld sonst zwei Zeilen hoch
  const [titleHeight, setTitleHeight] = useState<number>(TITLE_LINE);
  const ownRef = useRef<View>(null);
  const titleRef = title?.nudge?.ref ?? ownRef;
  // „Fertig“ oder Enter im Titel springt ins nächste Feld (Nudge.tsx)
  const titleInputRef = useRef<TextInput>(null);
  const goNext = useNextField(titleInputRef, titleRef);
  const hinted = !title?.error && !!title?.nudge?.hint;
  const titleHelper = title?.error ?? title?.nudge?.hint;
  // Ohne Rahmen (Daria, 24.10.2026); ein Fehler zeigt einen roten Rand, das aktive Feld einen lila (Daria, 2026-11-09)
  const accent = useFocusColor();
  const titleBorder = title?.error || hinted ? color.accent.error : focused ? accent : 'transparent';
  // Leere Fläche: Solange der Finger drauf ist, lila Rahmen wie ein aktives Feld (Daria, 2026-11-09)
  const [pressing, setPressing] = useState(false);
  // Browser: Ein Bild auf die Fläche ziehen wählt es wie die Mediathek, auch über einem schon gewählten Foto (ImageDrop.tsx).
  // Darüber zeigt die leere Fläche denselben Rand wie beim Drücken, das Foto einen Rand gleicher Art.
  const drop = useImageDrop((dropped) => crop.picked(dropped[0]));
  const active = pressing || drop.dragging;
  const emptyText = (
    <>
      <Icon name="camera" />
      <Text style={[text.body, { color: color.text.primary }]}>{video ? t('Foto oder Video hinzufügen') : t('Foto aufnehmen oder auswählen')}</Text>
      <Text style={[text.caption, { color: error ? color.accent.error : color.text.secondary }]}>{hint}</Text>
    </>
  );

  return (
    <View style={formStyles.field}>
      {/* Das Titelfeld liegt neben der Fläche und nicht in ihr. Auf Android reicht ein Tippen ins Feld
          sonst an die Fläche weiter, und die Bildauswahl geht auf (Daria, 25.10.2026). */}
      <View
        ref={drop.dropRef}
        style={[
          styles.photoPicker,
          !photo && styles.photoPickerEmpty,
          !photo ? { borderColor: tone.secondary } : null,
          !photo && error ? styles.photoPickerError : null,
          title ? styles.photoPickerTitled : null,
          title && !photo ? styles.photoPickerTitledEmpty : null,
          !photo && error && title ? styles.photoPickerTitledEmptyPressed : null,
          !photo && active ? [styles.photoPickerPressed, { borderColor: accent }] : null,
          !photo && active && title ? styles.photoPickerTitledEmptyPressed : null,
        ]}
      >
        {/* Mit Foto und Titel: Tippen aufs Foto schreibt den Titel, das Foto ändert der Knopf oben rechts (Daria, 30.10.2026) */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={photo && title ? t('Titel eingeben') : photo ? (videoOf(photo) ? t('Video ändern') : t('Foto ändern')) : video ? t('Foto oder Video hinzufügen') : t('Foto aufnehmen oder auswählen')}
          accessibilityHint={photo && title ? undefined : hint}
          onPress={photo && title ? () => titleInputRef.current?.focus() : choose}
          onPressIn={() => setPressing(true)}
          onPressOut={() => setPressing(false)}
          style={StyleSheet.absoluteFill}
        >
          {photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          {videoOf(photo) ? <PlayBadge size={56} /> : null}
          {!photo && !title ? <View style={styles.photoEmptyText}>{emptyText}</View> : null}
        </Pressable>
        {photo && overlay ? overlay : null}
        {/* Mit Titel liegt der Hinweis im Fluss über dem Titel, damit die Fläche nur so hoch ist wie nötig
            (Daria, 27.10.2026). Tippen geht durch ihn hindurch an die Fläche. */}
        {!photo && title ? <View style={styles.photoEmptyTextTitled}>{emptyText}</View> : null}
        {photo && title ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Foto ändern')}
            onPress={choose}
            style={({ pressed }) => [styles.photoChange, pressed && styles.photoChangePressed]}
          >
            {Platform.OS === 'web' ? null : <BlurView intensity={30} tint={appLook.scheme} style={StyleSheet.absoluteFill} />}
            <View style={styles.overBlur}>
              <Icon name="camera" size={18} />
            </View>
          </Pressable>
        ) : null}
        {photo && onSticker ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Sticker aufkleben')}
            onPress={onSticker}
            style={({ pressed }) => [styles.photoChange, title ? styles.photoSticker : null, pressed && styles.photoChangePressed]}
          >
            {Platform.OS === 'web' ? null : <BlurView intensity={30} tint={appLook.scheme} style={StyleSheet.absoluteFill} />}
            <View style={styles.overBlur}>
              <Icon name="sticker" size={18} />
            </View>
          </Pressable>
        ) : null}
        {title ? (
          <Pressable
            ref={titleRef}
            accessible={false}
            onPress={() => titleInputRef.current?.focus()}
            style={(state) => {
              // Ruhig: heller und mit Blur; Tippen, Fahren mit der Maus oder Schreiben: dunkler (Daria, 30.10.2026)
              const active = focused || state.pressed || (state as { hovered?: boolean }).hovered;
              return [
                styles.photoTitle,
                photo ? styles.photoTitleOnPhoto : null,
                photo && active ? styles.photoTitleActive : null,
                focused || hinted ? styles.photoTitleFocused : null,
                { borderColor: titleBorder },
              ];
            }}
          >
            {/* Blur macht nur das Foto dahinter unscharf: im Browser per backdrop-filter am Feld selbst, sonst BlurView darunter */}
            {photo && Platform.OS !== 'web' ? <BlurView intensity={30} tint={appLook.scheme} style={StyleSheet.absoluteFill} /> : null}
            <TextInput
              ref={titleInputRef}
              value={title.value}
              onChangeText={(v) => {
                title.nudge?.clear();
                title.onChange(v);
              }}
              maxLength={title.maxLength ?? 60}
              placeholder={title.optional ? t('Titel (optional)') : t('Titel eingeben')}
              placeholderTextColor={color.text.placeholder}
              selectionColor={accent}
              accessibilityLabel={title.optional ? t('Titel (optional)') : t('{label}, Pflichtfeld', { label: t('Titel') })}
              accessibilityHint={titleHelper}
              multiline
              scrollEnabled={false}
              // Mehrzeilig nur zum Umbrechen: Enter schreibt keinen Zeilenumbruch, sondern geht weiter.
              // Der Browser kennt nur `blurOnSubmit` (react-native-web).
              submitBehavior={goNext ? 'submit' : 'blurAndSubmit'}
              {...(Platform.OS === 'web' ? ({ blurOnSubmit: true } as object) : null)}
              returnKeyType={goNext ? 'next' : 'done'}
              onSubmitEditing={() => goNext?.()}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onContentSizeChange={(e) => setTitleHeight(Math.max(TITLE_LINE, Math.ceil(e.nativeEvent.contentSize.height)))}
              {...(Platform.OS === 'web' ? ({ rows: 1 } as object) : null)}
              style={[styles.photoTitleInput, styles.overBlur, { height: titleHeight }]}
            />
          </Pressable>
        ) : null}
        {photo && drop.dragging ? <DropRing radius={radius.md} /> : null}
      </View>
      {titleHelper ? <Text style={[formStyles.helper, title?.error ? formStyles.helperError : nudgeStyles.hint]}>{titleHelper}</Text> : null}
      {crop.cropper}
    </View>
  );
}


const styles = themed(() => StyleSheet.create({
  extraRow: { flexDirection: 'row', gap: space[8] },
  captionList: { gap: space[16] },
  // Foto unten bündig mit dem Feld, die Beschriftung steht darüber
  captionRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space[12] },
  captionThumb: { width: 48, height: 48, borderRadius: radius.md, overflow: 'hidden' },
  flexFill: { flex: 1 },
  extraTile: { width: 88, height: 88, borderRadius: radius.md, overflow: 'hidden' },
  extraAdd: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: fields.line,
    borderStyle: 'dashed',
    borderColor: fields.inkLine ? color.text.primary : color.text.secondary,
  },
  extraRemove: {
    position: 'absolute',
    top: space[4],
    right: space[4],
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(31,33,35,0.75)',
  },
  photoPicker: {
    height: 240,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[8],
    overflow: 'hidden',
  },
  photoPickerEmpty: { borderWidth: fields.line, borderStyle: 'dashed', borderColor: fields.inkLine ? color.text.primary : color.text.secondary },
  // Fehler: durchgezogener, kräftiger Rand wie beim aktiven Feld, nur in der Fehlerfarbe (Daria, 2026-11-12)
  photoPickerError: { borderWidth: stroke.focus, borderStyle: 'solid', borderColor: color.accent.error },
  // Gedrückt: durchgezogener, kräftiger lila Rand; das Innere rückt um die Differenz ein, damit nichts springt
  photoPickerPressed: { borderWidth: stroke.focus, borderStyle: 'solid', borderColor: color.accent.focus },
  photoPickerTitledEmptyPressed: {
    padding: space[12] - (stroke.focus - fields.line),
    paddingTop: space[24] - (stroke.focus - fields.line),
  },
  photoPickerTitled: { height: 300, justifyContent: 'flex-end', alignItems: 'stretch', padding: space[12] },
  photoEmptyText: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 72, alignItems: 'center', justifyContent: 'center', gap: space[8] },
  // Leere Fläche mit Titel: so hoch wie der Inhalt. Oben wenig Luft, zum Titel etwas weniger als vorher (Daria, 27.10.2026)
  photoPickerTitledEmpty: { height: 'auto', justifyContent: 'flex-start', paddingTop: space[24], gap: space[48] },
  photoEmptyTextTitled: { alignItems: 'center', gap: space[8], pointerEvents: 'none' },
  photoTitle: {
    paddingVertical: space[12],
    paddingHorizontal: space[16],
    borderRadius: radius.md,
    backgroundColor: color.bg.glass,
    borderWidth: stroke.ultraThin,
    overflow: 'hidden',
  },
  // Auf dem Foto: weniger dunkel, dafür Blur (Daria, 30.10.2026)
  photoTitleOnPhoto: { backgroundColor: color.bg.sheet, ...webBlur },
  photoTitleActive: { backgroundColor: color.bg.glass },
  // Aktives Feld mit kräftigerem lila Rand; das Innere rückt um die Differenz ein, damit nichts springt
  photoTitleFocused: {
    borderWidth: stroke.focus,
    paddingVertical: space[12] - (stroke.focus - stroke.ultraThin),
    paddingHorizontal: space[16] - (stroke.focus - stroke.ultraThin),
  },
  // Foto ändern: runder Knopf oben rechts, wenn Tippen aufs Foto den Titel öffnet
  photoChange: {
    position: 'absolute',
    top: space[12],
    right: space[12],
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.sheet,
    ...webBlur,
  },
  photoChangePressed: { backgroundColor: color.bg.glass },
  // Sticker links neben der Kamera, 8 Luft wie zwischen Knöpfen einer Reihe
  photoSticker: { right: space[12] + 40 + space[8] },
  // Über dem Blur: absolut liegende Flächen malen sonst über den Inhalt
  overBlur: { position: 'relative', zIndex: 1 },
  photoTitleInput: { ...text.cardTitle, color: color.text.primary, padding: 0, textAlign: 'center', outlineStyle: 'none', overflow: 'hidden' } as never,
}));
