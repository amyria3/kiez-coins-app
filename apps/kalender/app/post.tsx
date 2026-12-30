import { useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';

import { useAccount } from '@kiezcoins/daten/lib/account';
import { errorText } from '@kiezcoins/daten/lib/errors';
import { useSession } from '@kiezcoins/daten/lib/session';
import { ExtraPhotos, PhotoPicker } from '@kiezcoins/posts/components/PhotoFields';
import { PhotoTextOnPhoto } from '@kiezcoins/posts/components/PhotoText';
import { SheetEditor, pagesText } from '@kiezcoins/posts/components/TextSheets';
import { PHOTO_TAG } from '@kiezcoins/posts/components/WithMentions';
import { TagTextField } from '@kiezcoins/posts/components/compose/TagTextField';
import { createChallenge } from '@kiezcoins/posts/data/remote/write';
import type { ExtraPhoto, ImageSource, PhotoText } from '@kiezcoins/posts/data/types';
import { PostEnvProvider } from '@kiezcoins/posts/env';
import { t } from '@kiezcoins/sprache/texts';
import { APP_NAME } from '@kiezcoins/sprache/appNames';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup } from '@kiezcoins/ui/components/Form';
import { Segments } from '@kiezcoins/ui/components/Segments';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { PrivateSignalProvider } from '@kiezcoins/ui/theme/signal';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';

import { keepNewPost } from '../components/FeedList';
import { kalenderPostEnv } from '../lib/postEnv';

type Kind = 'photo' | 'text';
type Audience = 'private' | 'kiez' | 'everywhere';

const KINDS = [
  { key: 'photo' as const, label: 'Bild' },
  { key: 'text' as const, label: 'Text' },
];

/** Wie lange ein öffentlicher Post im Feed steht, wie in KiezCoins vorgewählt (Erstellen, `durationDays`) */
const DAYS = 7;

/**
 * Neuer Post im Kalender (Blatt H, Kopf-Aktion „Neuer Post“ im Feed). Dieselben Felder wie im Erstellen-Blatt von
 * KiezCoins aus `@kiezcoins/posts`: Bild mit Titel, Text auf dem Foto und weiteren Fotos, oder Text auf Blättern. Wie
 * in „Me & Myself“ ist „Nur für Dich“ vorgewählt (Daria, 2026-11-13); Kiez und Überall gehen mit dem eigenen Kiez als
 * Ort und ohne eigene Seite für Ort und Dauer.
 */
export default function NewPost() {
  useLook();
  const goBack = useGoBack();
  const { loading, session } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  return (
    <SubScreen title="Neuer Post" navigation="back" onLeadingPress={goBack} backLabel="Zurück zum Feed" column={DESKTOP_MENU_WIDTH}>
      <Form me={session.user.id} />
    </SubScreen>
  );
}

function Form({ me }: { me: string }) {
  const router = useRouter();
  const { kiez } = useAccount();
  const env = useMemo(() => kalenderPostEnv(me, kiez), [me, kiez]);
  const [kind, setKind] = useState<Kind>('photo');
  const [audience, setAudience] = useState<Audience>('private');
  const [photo, setPhoto] = useState<ImageSource | undefined>();
  const [extras, setExtras] = useState<ExtraPhoto[]>([]);
  const [photoText, setPhotoText] = useState<PhotoText | undefined>();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pages, setPages] = useState<string[]>(['']);
  const [font, setFont] = useState('inter');
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const isPrivate = audience === 'private';
  const missing = kind === 'photo' ? !photo : !pagesText(pages);

  const post = async () => {
    if (missing) return setShowErrors(true);
    setBusy(true);
    try {
      const created = await createChallenge(me, {
        type: 'photo',
        title: title.trim(),
        text: kind === 'photo' ? body.trim() : '',
        // Öffentlich steht der eigene Kiez als Ort am Post, wie im Erstellen-Blatt vorbelegt
        location: isPrivate ? '' : (kiez ?? ''),
        deadline: new Date(Date.now() + DAYS * 86_400_000).toISOString(),
        ...(kind === 'photo'
          ? { photo, extras, photoText: photoText?.text.trim() ? photoText : undefined }
          : { pages, sheetFont: font }),
        private: isPrivate,
        localOnly: audience === 'kiez',
      });
      await keepNewPost(me, created);
      router.replace('/?ansicht=feed');
    } catch (e) {
      Alert.alert(t('Nicht veröffentlicht'), errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PostEnvProvider value={env}>
      {/* „Nur für Dich“ in Gelb wie „Me & Myself“ in KiezCoins (Daria, 2026-11-12) */}
      <PrivateSignalProvider value={isPrivate}>
        <View style={styles.all}>
          <Segments tabs={KINDS} selectedKey={kind} onChange={setKind} accent />
          {kind === 'photo' ? (
            <>
              <PhotoPicker
                photo={photo}
                error={showErrors && !photo}
                hint={showErrors && !photo ? 'Bitte ein Foto hinzufügen.' : isPrivate ? 'Halte fest, was Dir gefällt.' : 'Zeige Deinem Kiez, was Dir gefällt.'}
                onChange={setPhoto}
                title={{ value: title, onChange: setTitle, optional: true }}
                overlay={<PhotoTextOnPhoto value={photoText} onChange={setPhotoText} />}
              />
              {photo ? <Text style={styles.hint}>Tippe aufs Foto, um Text darauf zu schreiben. Ziehe ihn mit dem Finger an seinen Platz.</Text> : null}
              {photo ? (
                <ExtraPhotos
                  photos={extras.map((e) => e.photo)}
                  onAdd={(p) => setExtras((all) => [...all, { photo: p }].slice(0, 2))}
                  onRemove={(index) => setExtras((all) => all.filter((_, i) => i !== index))}
                />
              ) : null}
              <TagTextField label="Dein Text" tag={PHOTO_TAG} value={body} onChangeText={setBody} maxLength={500} mentions={false} />
            </>
          ) : (
            <>
              <SheetEditor title={title} onTitleChange={setTitle} pages={pages} onPagesChange={setPages} fontKey={font} onFontChange={setFont} mentions={false} />
              {showErrors && missing ? <Text style={styles.error}>Schreib etwas auf das Blatt.</Text> : null}
            </>
          )}
          <FieldGroup label="Wer sieht es?">
            <ChipGroup>
              <Chip label="Nur für Dich" selected={isPrivate} onPress={() => setAudience('private')} />
              {/* Öffentlich nur mit Kiez (Ohne Kiez darf man nur lesen, PostEnv) */}
              {kiez ? <Chip label="Kiez" selected={audience === 'kiez'} onPress={() => setAudience('kiez')} /> : null}
              {kiez ? <Chip label="Überall" selected={audience === 'everywhere'} onPress={() => setAudience('everywhere')} /> : null}
            </ChipGroup>
            {/* Der Feed im Kalender ist privat: Wer öffentlich postet, erfährt vorher, wo der Post dann steht */}
            {isPrivate ? null : <Text style={styles.hint}>{t('Steht dann im Feed von {social}. Hier im Kalender siehst Du nur, was nur für Dich ist.', { social: APP_NAME.social })}</Text>}
          </FieldGroup>
          <Button label={busy ? 'Wird gepostet …' : 'Posten'} busy={busy} disabled={busy} onPress={() => void post()} />
        </View>
      </PrivateSignalProvider>
    </PostEnvProvider>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    all: { gap: space[24] },
    hint: { ...text.hint, color: color.text.secondary },
    error: { ...text.hint, color: color.accent.error },
  }),
);
