import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup, Notice } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup, TextField } from '@kiezcoins/ui/components/Form';
import { choosePhoto } from '../../../components/PhotoFields';
import { DropRing, useImageDrop } from '../../../components/ImageDrop';
import { usePhotoCrop } from '../../../components/PhotoCropper';
import { useNudge } from '@kiezcoins/ui/components/Nudge';
import { useLiveForm } from '@kiezcoins/ui/components/SaveMark';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { addDays, localDate, parseDate, TIME } from '@kiezcoins/daten/data/reminders';
import { CrosspostRow } from '../../../components/compose/CrosspostRow';
import { crosspostEvent, EXCLUSIVE_PLATFORMS, loadCrosspostSelection, useCrosspostEnabled, type LivePlatform } from '../../../data/crosspost';
import { createEvent, loadEvent, loadShowcase, updateEvent } from '../../../data/showcase';
import { useStore } from '../../../data/store';
import { errorText } from '../../../data/remote';
import { t } from '@kiezcoins/sprache/texts';
import type { ImageSource } from '../../../data/types';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { themed, color, radius, space, text } from '@kiezcoins/ui/theme/tokens';
import { useLook } from '@kiezcoins/ui/theme/look';
import { useShowcaseRouteId, withShowcaseRoute } from '../../../components/showcase/ShowcaseRoute';

/** „2026-11-12“ und „19:00“ → Date in Ortszeit */
const at = (date: string, time: string) => {
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  return new Date(y, m - 1, d, h, min);
};

/** Date → „24.12.2026“ und „19:00“ für die Felder */
const dateText = (d: Date) => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
const timeText = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/**
 * Route `schaufenster/[id]/termin` (Daria, 2026-11-10): Termin mit Titel, Bild, Beginn, Ende, Ort und Text.
 * Datum wie bei Erinnerungen: Heute, Morgen oder ein Datum.
 * Mit `?termin=<id>` ändert sie einen bestehenden Termin, aus dem Menü an der Karte im Schaufenster (Daria, 01.12.2026).
 * Dann ohne Weiterposten: Der Termin ist schon unterwegs. Bearbeiten speichert live wie „Erinnerung bearbeiten“
 * (Maria Arkadieff, 2026-12-30, „ja passt“): Textfelder beim Verlassen, Bild und „Wann?“ sofort, danach
 * „✓ Gespeichert“ an der Zeile. Anlegen behält den Knopf „Termin erstellen“.
 */
export default withShowcaseRoute(NewShowcaseEvent);

function NewShowcaseEvent() {
  useLook();
  const { termin } = useLocalSearchParams<{ termin?: string }>();
  // Id auch unter `/schaufenster/<kurzname>` (components/showcase/ShowcaseRoute.tsx)
  const id = useShowcaseRouteId();
  const editing = !!termin;
  const goBack = useGoBack();
  const { currentUserId } = useStore();
  const [title, setTitle] = useState('');
  const [image, setImage] = useState<ImageSource | undefined>();
  // Beim Bearbeiten erst live speichern, wenn der Termin geladen ist
  const [loaded, setLoaded] = useState(!editing);
  const saves = useLiveForm(editing && loaded);
  const { autosave } = saves;
  // Ausschnitt im Format des Terminbilds (16:9), über „Ausschnitt ändern“ im Menü (Daria, 01.12.2026)
  const crop = usePhotoCrop(saves.choose('image', setImage), 16 / 9);
  // Browser: Bild hierher ziehen (ImageDrop.tsx)
  const drop = useImageDrop((dropped) => crop.picked(dropped[0]));
  const [day, setDay] = useState<'today' | 'tomorrow' | 'other'>('other');
  const [date, setDate] = useState('');
  const [from, setFrom] = useState('');
  const [until, setUntil] = useState('');
  const [location, setLocation] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // Weiterposten wie beim Post (Daria, 2026-11-18): abwählen gilt nur für diesen Termin
  const crosspost = useCrosspostEnabled();
  const [crosspostOff, setCrosspostOff] = useState<LivePlatform[]>([]);
  // Exklusives Schaufenster: Weiterposten nur nach Telegram (Daria, 2026-11-28)
  const [exclusive, setExclusive] = useState(false);
  useEffect(() => {
    loadShowcase(id, currentUserId).then((d) => setExclusive(!!d && d.showcase.visibility !== 'public'));
  }, [id, currentUserId]);
  // Beim Bearbeiten die Felder mit dem Termin füllen
  useEffect(() => {
    if (!termin) return;
    loadEvent(termin).then((e) => {
      if (e) {
        const start = new Date(e.startsAt);
        setTitle(e.title);
        setImage(e.image);
        setDay('other');
        setDate(dateText(start));
        setFrom(timeText(start));
        setUntil(e.endsAt ? timeText(new Date(e.endsAt)) : '');
        setLocation(e.location ?? '');
        setBody(e.body ?? '');
      } else setFailed(t('Diesen Termin gibt es nicht mehr.'));
      setLoaded(true);
    });
  }, [termin]);

  const onDate = day === 'today' ? localDate() : day === 'tomorrow' ? localDate(addDays(1)) : parseDate(date);
  const fromOk = TIME.test(from.trim());
  const untilOk = !until.trim() || TIME.test(until.trim());
  const start = onDate && fromOk ? at(onDate, from.trim()) : null;
  // Ende vor dem Beginn: Der Termin geht über Mitternacht
  const end = start && until.trim() && untilOk ? (() => {
    const e = at(onDate!, until.trim());
    return e <= start ? addDays(1, e) : e;
  })() : undefined;
  const ready = loaded && !!title.trim() && !!start && untilOk;
  // Grauer Button zeigt aufs erste Feld, das noch fehlt (Daria, 2026-11-13)
  const titleField = useNudge();
  const dateField = useNudge();
  const fromField = useNudge();
  const untilField = useNudge();
  const whyDisabled = () => {
    if (busy) return;
    if (!title.trim()) return titleField.nudge('Gib einen Titel ein.');
    if (!onDate) return dateField.nudge('Gib ein Datum ein, z. B. 24.12.');
    if (!fromOk) return fromField.nudge('Gib eine Uhrzeit ein, z. B. 19:00.');
    if (!untilOk) return untilField.nudge('Bitte so: 22:00');
  };

  // Bearbeiten: schreibt den Stand der Felder. Ein schon hochgeladenes Bild geht nicht bei jedem Feld noch einmal mit.
  const uploaded = useRef<ImageSource | undefined>(undefined);
  const write = async (): Promise<boolean> => {
    if (!termin || !start) return false;
    setFailed(null);
    try {
      await updateEvent(termin, currentUserId, { title, body, image: image === uploaded.current ? undefined : image, startsAt: start, endsAt: end, location });
      uploaded.current = image;
      return true;
    } catch (error) {
      setFailed(errorText(error));
      return false;
    }
  };
  // Woran Live-Speichern einen neuen Stand erkennt: Ist er unverändert, schreibt es nichts
  const snapshot = JSON.stringify([title.trim(), image, day, date.trim(), from.trim(), until.trim(), location.trim(), body.trim()]);

  const save = async () => {
    if (!start) return;
    setBusy(true);
    setFailed(null);
    try {
      const eventId = await createEvent(id, currentUserId, { title, body, image, startsAt: start, endsAt: end, location });
      // Läuft im Hintergrund; Fehler stehen in crosspost_event_posts und stören das Anlegen nicht
      if (crosspost) {
        loadCrosspostSelection()
          .then((platforms) =>
            crosspostEvent(
              eventId,
              platforms.filter((p) => !crosspostOff.includes(p) && (!exclusive || EXCLUSIVE_PLATFORMS.includes(p))),
            ),
          )
          .catch(() => undefined);
      }
      goBack();
    } catch (error) {
      setFailed((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SubScreen
      title={editing ? 'Termin bearbeiten' : 'Termin erstellen'}
      navigation="back"
      onLeadingPress={goBack}
      actions={editing ? undefined : <Button label="Termin erstellen" busy={busy} disabled={!ready} whyDisabled={whyDisabled} onPress={save} />}
    >
      <Pressable ref={drop.dropRef} onPress={() => choosePhoto(crop.picked, { title: 'Bild zum Termin', extra: crop.cropOption(image) })} accessibilityRole="button" accessibilityLabel={t('Bild wählen')} style={styles.image}>
        {image ? <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" /> : (
          <>
            <Icon name="camera" />
            <Text style={styles.meta}>Bild hinzufügen (optional)</Text>
          </>
        )}
        {drop.dragging ? <DropRing radius={radius.md} /> : null}
      </Pressable>
      {crop.cropper}
      <TextField label="Titel" required {...autosave('title')} value={title} onChangeText={setTitle} maxLength={80} placeholder="Flohmarkt im Hof" nudge={titleField} />
      <FieldGroup label="Wann?" saveState={saves.mark('day')}>
        <ChipGroup>
          <Chip label="Heute" selected={day === 'today'} onPress={() => saves.choose('day', setDay)('today')} />
          <Chip label="Morgen" selected={day === 'tomorrow'} onPress={() => saves.choose('day', setDay)('tomorrow')} />
          <Chip label="Datum" selected={day === 'other'} onPress={() => saves.choose('day', setDay)('other')} />
        </ChipGroup>
        {day === 'other' ? (
          <TextField
            label="Datum"
            {...autosave('date')}
            value={date}
            onChangeText={setDate}
            placeholder="Datum im Format 01.01. oder 01.01.2001"
            keyboardType="numbers-and-punctuation"
            nudge={dateField}
            error={!date.trim() || parseDate(date) ? undefined : 'Bitte so: 01.01. oder 01.01.2001'}
          />
        ) : null}
        <View style={styles.times}>
          <View style={styles.flex}>
            <TextField
              label="Beginn"
              {...autosave('from')}
              required
              value={from}
              onChangeText={setFrom}
              placeholder="Format 19:00"
              keyboardType="numbers-and-punctuation"
              nudge={fromField}
              error={!from.trim() || fromOk ? undefined : 'Bitte so: 19:00'}
            />
          </View>
          <View style={styles.flex}>
            <TextField
              label="Ende"
              {...autosave('until')}
              value={until}
              onChangeText={setUntil}
              placeholder="Format 22:00"
              keyboardType="numbers-and-punctuation"
              nudge={untilField}
              error={untilOk ? undefined : 'Bitte so: 22:00'}
            />
          </View>
        </View>
      </FieldGroup>
      <TextField label="Ort" {...autosave('location')} value={location} onChangeText={setLocation} maxLength={160} placeholder="Hinterhof, Karl-Liebknecht-Str. 1" />
      <TextField label="Text" multiline {...autosave('body')} value={body} onChangeText={setBody} maxLength={1000} />
      {editing ? null : <CrosspostRow off={crosspostOff} onChange={setCrosspostOff} exclusive={exclusive} />}
      {failed ? <Notice variant="warning" message={failed} /> : null}
      {saves.element({ ready, snapshot, write })}
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  image: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: color.bg.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[8],
  },
  meta: { ...text.caption, color: color.text.secondary },
  times: { flexDirection: 'row', gap: space[12] },
  flex: { flex: 1 },
}));
