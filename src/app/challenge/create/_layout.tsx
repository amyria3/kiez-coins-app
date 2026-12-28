import { createContext, useCallback, useContext, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { Alert } from 'react-native';
import { Stack, useGlobalSearchParams, useRouter } from 'expo-router';

import { findPlace, roundCoords, type Coords } from '@kiezcoins/daten/data/location';
import { useStore } from '../../../data/store';
import { captionsFor } from '../../../data/captions';
import type { Challenge, ExtraPhoto, ImageSource, PhotoText, PlacedSticker } from '../../../data/types';
import { parseStickers } from '../../../data/stickerPlacement';
import { posterOf, withVideoParam } from '../../../data/video';
import type { Participation, Riddle } from '../../../data/remote';
import { LIVE_PLATFORMS, type LivePlatform } from '../../../data/crosspost';
import { useSpaceOverride } from '@kiezcoins/ui/theme/signal';
import { color, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { WaitForData } from '../../../components/WaitForData';
import { useLook } from '@kiezcoins/ui/theme/look';
import { feedHref } from '../../../lib/feedLink';

// Entwurf einer neuen Challenge über beide Schritte und die Vorschau hinweg.
// Mit `draftId` (z. B. aus „Deine Challenges“) startet der Flow mit einem gespeicherten Entwurf.
// Mit `copyOf` startet er als neue Challenge mit Fotos, Titel, Text, Ort und Bounty einer alten.
export type Draft = {
  /** ID des gespeicherten Entwurfs in Supabase */
  id?: string;
  /** `individual`: Challenge, hier muss etwas getan werden. `photo`: nur ein schönes Bild, ohne Coins. */
  type: 'individual' | 'photo';
  photo?: ImageSource;
  /** Pfad des schon hochgeladenen Fotos. Wird beim Ändern des Fotos geleert. */
  imagePath?: string;
  /** Bis zu 2 weitere Fotos */
  extras: ExtraPhoto[];
  title: string;
  text: string;
  location: string;
  bountyAmount?: number;
  /** Edensteine statt Euro (Daria, 27.10.2026). Nie zusammen mit `bountyAmount`. */
  edensteine?: number;
  durationDays: number;
  /** Auf rund 100 m gerundeter Punkt für Entfernungen im Feed */
  coords?: Coords;
  /** Modus „Privat“: nur Bild, nur für Dich sichtbar (Daria, 27.10.2026) */
  private?: boolean;
  /** Mehrere Personen (Daria, 27.10.2026). Ohne Angabe eine Person, offen. */
  participation?: Participation;
  /** Nur im Kiez, nicht in „Überall“ (Daria, 29.10.2026). Seit 01.12.2026 bestimmt das der Reiter beim Posten, kein Schalter */
  localOnly?: boolean;
  /** „Sehr privat“: kein Teilen, alte Links zu den Fotos gesperrt (Daria, 15.11.2026) */
  veryPrivate?: boolean;
  /** Nur Bild: Text auf dem Foto, mit dem Finger verschoben (Daria, 29.10.2026) */
  photoText?: PhotoText;
  /** Der gespeicherte Entwurf hatte schon Text auf dem Foto: Leeren löscht ihn dann auch in der Datenbank. */
  hadPhotoText?: boolean;
  /** Nur Bild mit 2 bis 3 Fotos: Bildunterschrift je Foto (Maria Arkadieff, 2026-12-23) */
  captions?: string[];
  /** Der gespeicherte Entwurf hatte schon Bildunterschriften: Leeren löscht sie dann auch in der Datenbank. */
  hadCaptions?: boolean;
  /** Nur Bild: eigene Sticker auf dem Foto (Maria Arkadieff, 10.12.2026) */
  stickers?: PlacedSticker[];
  /** Der gespeicherte Entwurf hatte schon Sticker: Abziehen aller löscht sie dann auch in der Datenbank. */
  hadStickers?: boolean;
  /** Post nur mit Text: Blätter statt Foto (Daria, 07.11.2026) */
  pages?: string[];
  /** Schrift der Blätter (data/sheetFonts.ts) */
  sheetFont?: string;
  /** Weiterposten: im Erstellen-Blatt für diesen Post abgewählte Plattformen (Daria, 13.11.2026) */
  crosspostOff?: LivePlatform[];
  /** Rätsel: Frage und Lösungen, die erste ist die Lösung (Daria, 10.12.2026) */
  riddle?: Riddle;
};

/**
 * Text auf dem Foto zum Speichern: nur bei Bildern. `null` löscht gespeicherten Text, `undefined` schickt nichts.
 */
export const photoTextInput = (d: Draft): PhotoText | null | undefined =>
  d.type === 'photo' && d.photoText?.text.trim() ? d.photoText : d.hadPhotoText ? null : undefined;

/** Bildunterschriften zum Speichern: nur bei Bildern. `[]` löscht gespeicherte, `undefined` schickt nichts. */
export const captionsInput = (d: Draft): string[] | undefined => {
  const list = d.type === 'photo' ? captionsFor(d.captions, (d.photo ? 1 : 0) + d.extras.length) : [];
  return list.length ? list : d.hadCaptions ? [] : undefined;
};

/** Sticker zum Speichern: nur bei Bildern. `null` löscht gespeicherte, `undefined` schickt nichts. */
export const stickersInput = (d: Draft): PlacedSticker[] | null | undefined =>
  d.type === 'photo' && d.stickers?.length ? d.stickers : d.hadStickers ? null : undefined;

const emptyDraft = (kiez?: string): Draft => ({ type: 'individual', title: '', text: '', location: kiez ?? '', durationDays: 7, extras: [] });

function fromChallenge(c: Challenge): Draft {
  return {
    id: c.id,
    type: c.type === 'photo' ? 'photo' : 'individual',
    photo: c.image,
    imagePath: c.imagePath,
    extras: c.extraImages ?? [],
    title: c.title,
    text: c.text,
    location: c.location,
    bountyAmount: c.bountyAmount,
    edensteine: c.edensteine,
    participation: c.maxParticipants ? { max: c.maxParticipants, mode: c.joinMode ?? 'open' } : undefined,
    durationDays: 7,
    coords: c.coords,
    private: c.private,
    localOnly: c.localOnly,
    veryPrivate: c.veryPrivate,
    photoText: c.photoText,
    hadPhotoText: !!c.photoText,
    captions: c.photoCaptions,
    hadCaptions: !!c.photoCaptions?.length,
    stickers: c.stickers,
    hadStickers: !!c.stickers?.length,
    pages: c.pages,
    sheetFont: c.sheetFont,
    ...(c.riddle
      ? {
          riddle: {
            question: c.riddle.question,
            answers: c.riddle.answers ?? [],
            font: c.riddle.font,
            stickers: c.riddle.stickers,
            ...(c.riddle.imagePath ? { image: { path: c.riddle.imagePath, photo: c.riddle.image } } : {}),
          },
        }
      : {}),
  };
}

/** Foto und weitere Fotos aus den Parametern, mit den Videos an ihren Stellen */
function slidesFromParams(photo: string | undefined, extraUris: string[], videoList: string | undefined) {
  const [main, ...more] = withVideoParam<ImageSource | undefined>([photo ? { uri: photo } : undefined, ...extraUris.map((uri) => ({ uri }))], videoList);
  return { ...(main ? { photo: main } : {}), extras: more.flatMap((p) => (p ? [{ photo: p }] : [])) };
}

/** Kopie einer Challenge: ohne id, Pfade und Videos, damit die Fotos neu hochgeladen werden. */
function copyOf(c: Challenge): Draft {
  return {
    ...fromChallenge(c),
    id: undefined,
    imagePath: undefined,
    hadPhotoText: undefined,
    hadCaptions: undefined,
    hadStickers: undefined,
    photo: c.image && posterOf(c.image),
    extras: (c.extraImages ?? []).map((e) => ({ photo: posterOf(e.photo) })),
  };
}

/** Hat die Person schon etwas eingegeben? Dann lohnt sich ein Entwurf. */
export const hasContent = (d: Draft) =>
  !!d.photo || d.extras.length > 0 || !!d.title.trim() || !!d.text.trim() || !!d.pages?.some((p) => p.trim()) || !!d.riddle?.question.trim();

/** Speichert den Entwurf und schließt den Flow. */
export function useSaveDraft() {
  const router = useRouter();
  const { saveDraft } = useStore();
  const [draft, setDraft] = useDraft();
  const [busy, setBusy] = useState(false);
  const save = useCallback(async () => {
    setBusy(true);
    try {
      const saved = await saveDraft(draft.id, {
        type: draft.type,
        title: draft.title,
        text: draft.text,
        location: draft.location,
        bountyAmount: draft.type === 'photo' ? undefined : draft.bountyAmount,
        edensteine: draft.type === 'photo' ? undefined : draft.edensteine,
        participation: draft.type === 'photo' ? undefined : draft.participation,
        // Mit `imagePath` nicht neu hochgeladen, trägt aber ein Video am ersten Slide
        photo: draft.photo,
        imagePath: draft.imagePath,
        coords: draft.coords,
        extras: draft.extras,
        private: draft.private,
        localOnly: draft.localOnly,
        veryPrivate: draft.veryPrivate,
        photoText: photoTextInput(draft),
        photoCaptions: captionsInput(draft),
        stickers: stickersInput(draft),
        pages: draft.pages,
        sheetFont: draft.sheetFont,
        ...(draft.type === 'photo' && draft.riddle ? { riddle: draft.riddle } : {}),
      });
      setDraft((d) => ({ ...d, id: saved.id, hadPhotoText: !!saved.photoText, hadCaptions: !!saved.photoCaptions?.length, hadStickers: !!saved.stickers?.length, imagePath: saved.imagePath, extras: saved.extraImages?.length ? saved.extraImages : d.extras }));
      router.dismissTo(feedHref());
      router.push('/manage');
    } catch (error) {
      Alert.alert('Entwurf nicht gespeichert', (error as Error).message);
    } finally {
      setBusy(false);
    }
  }, [draft, saveDraft, setDraft, router]);
  return { save, busy };
}

const DraftContext = createContext<[Draft, Dispatch<SetStateAction<Draft>>] | null>(null);

export function useDraft() {
  const value = useContext(DraftContext);
  if (!value) throw new Error('useDraft nur innerhalb von challenge/create verwenden');
  return value;
}

export const unstable_settings = { initialRouteName: 'step-1' };

/** Flow „Challenge erstellen“: als Modal geöffnet, darin Schritte als Push. */
export default function CreateLayout() {
  useLook();
  const { draftId, copyOf } = useGlobalSearchParams<{ draftId?: string; copyOf?: string }>();
  // Nur Entwurf oder Kopie brauchen geladene Daten, sonst startete ein Entwurf leer und Speichern legte ihn doppelt an
  return (
    <WaitForData title="Challenge erstellen" skip={!draftId && !copyOf}>
      <CreateFlow />
    </WaitForData>
  );
}

function CreateFlow() {
  const { draftId, copyOf: copyId, title, text, photo, type, extras, privat: isPrivate, sehrprivat: veryPrivate, nurkiez: nearbyOnly, bildtext: imageText, sticker: stickerParam, seiten: pageList, schrift: sheetFont, ohne: without, raetsel: riddleParam, videos: videoList } = useGlobalSearchParams<{
    draftId?: string;
    copyOf?: string;
    /** Aus dem Erstellen-Blatt über dem Feed mitgebracht (components/compose) */
    title?: string;
    text?: string;
    photo?: string;
    type?: string;
    /** JSON-Liste mit Adressen weiterer Fotos */
    extras?: string;
    /** `1`: Modus „Privat“ */
    privat?: string;
    /** `1`: „Sehr privat“ */
    sehrprivat?: string;
    /** `1`: aus dem Reiter „Kiez“, nicht in „Überall“ (Daria, 01.12.2026) */
    nurkiez?: string;
    /** JSON: Text auf dem Foto ({ text, x, y }) */
    bildtext?: string;
    /** JSON-Liste: eigene Sticker auf dem Foto ({ path, x, y, s, r }) */
    sticker?: string;
    /** JSON-Liste: Blätter eines Posts nur mit Text */
    seiten?: string;
    /** Schrift der Blätter */
    schrift?: string;
    /** JSON-Liste: Plattformen, auf die dieser Post nicht weitergeht */
    ohne?: string;
    /** JSON: Rätsel ({ question, answers }) */
    raetsel?: string;
    /** JSON-Liste: gewählte Videos je Slide (`videoParam`, Videos in Posts, 2026-12-22) */
    videos?: string;
  }>();
  const { challenges, profile } = useStore();
  const draft = useState<Draft>(() => {
    const saved = draftId ? challenges.find((c) => c.id === draftId && c.status === 'draft') : undefined;
    if (saved) return fromChallenge(saved);
    const original = copyId ? challenges.find((c) => c.id === copyId) : undefined;
    if (original) return copyOf(original);
    let photoText: PhotoText | undefined;
    try {
      photoText = imageText ? (JSON.parse(imageText) as PhotoText) : undefined;
    } catch {
      photoText = undefined;
    }
    const stickers = parseStickers(stickerParam);
    let pages: string[] | undefined;
    try {
      const parsed = pageList ? (JSON.parse(pageList) as unknown) : undefined;
      pages = Array.isArray(parsed) ? parsed.map(String) : undefined;
    } catch {
      pages = undefined;
    }
    let crosspostOff: LivePlatform[] | undefined;
    try {
      const parsed = without ? (JSON.parse(without) as unknown) : undefined;
      crosspostOff = Array.isArray(parsed) ? parsed.filter((p): p is LivePlatform => LIVE_PLATFORMS.includes(p)) : undefined;
    } catch {
      crosspostOff = undefined;
    }
    let riddle: Riddle | undefined;
    try {
      const parsed = riddleParam ? (JSON.parse(riddleParam) as Riddle) : undefined;
      const questionStickers = parseStickers(parsed?.stickers);
      riddle =
        parsed && typeof parsed.question === 'string' && Array.isArray(parsed.answers)
          ? {
              question: parsed.question,
              answers: parsed.answers.map(String),
              ...(typeof parsed.font === 'string' ? { font: parsed.font } : {}),
              ...(questionStickers.length ? { stickers: questionStickers } : {}),
              ...(parsed.image && typeof parsed.image === 'object'
                ? { image: { photo: parsed.image.photo, ...(typeof parsed.image.path === 'string' ? { path: parsed.image.path } : {}) } }
                : parsed.image === null
                  ? { image: null }
                  : {}),
            }
          : undefined;
    } catch {
      riddle = undefined;
    }
    let extraUris: string[] = [];
    try {
      extraUris = extras ? (JSON.parse(extras) as string[]) : [];
    } catch {
      extraUris = [];
    }
    return {
      ...emptyDraft(profile.kiez),
      // Privat gibt es nur als Bild
      type: type === 'photo' || isPrivate === '1' ? 'photo' : 'individual',
      private: isPrivate === '1' || undefined,
      veryPrivate: veryPrivate === '1' || undefined,
      localOnly: (nearbyOnly === '1' && isPrivate !== '1') || undefined,
      title: title ?? '',
      text: text ?? '',
      ...slidesFromParams(photo, extraUris, videoList),
      ...(photoText?.text ? { photoText } : {}),
      ...(stickers.length ? { stickers } : {}),
      ...(pages?.length ? { pages, type: 'photo' as const, sheetFont } : {}),
      ...(crosspostOff?.length ? { crosspostOff } : {}),
      ...(riddle ? { riddle } : {}),
    };
  });
  const [, setDraft] = draft;
  // Neue Challenge: Ort aus dem Standort vorschlagen. Ohne Freigabe bleibt der Kiez stehen.
  useEffect(() => {
    if (draftId || copyId) return;
    let active = true;
    findPlace()
      .then((place) => {
        if (!active) return;
        setDraft((d) => ({
          ...d,
          coords: roundCoords(place.coords),
          // Nur ersetzen, solange die Person den Ort nicht selbst geändert hat
          location: d.location === (profile.kiez ?? '') ? (place.street ?? place.kiez) : d.location,
        }));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Unter „Privat“ gelb wie „Me & Myself“, auch in Dialogen über der Seite (Daria, 2026-11-15: Meldung war lila)
  useSpaceOverride(draft[0].private ? 'me' : undefined);
  return (
    <DraftContext.Provider value={draft}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg.screen, ...groundStyle } }}>
        <Stack.Screen name="success" options={{ gestureEnabled: false }} />
        {/* Kein Zurückwischen: seitlich ziehen gehört in der Vorschau den Fotos. Zurück über „Bearbeiten“. */}
        <Stack.Screen name="preview" options={{ gestureEnabled: false }} />
      </Stack>
    </DraftContext.Provider>
  );
}
