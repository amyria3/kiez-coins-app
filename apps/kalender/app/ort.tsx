import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';

import { placePoint } from '@kiezcoins/daten/data/placeSearch';
import { TIME } from '@kiezcoins/daten/data/reminders';
import { inWeek, mondayOf, type TravelPlace } from '@kiezcoins/daten/data/travelStart';
import { localDate } from '@kiezcoins/daten/data/reminderDates';
import { loadPlaces, removePlace, savePlace } from '@kiezcoins/daten/data/travelTimes';
import { WEEKDAYS, weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { useSession } from '@kiezcoins/daten/lib/session';
import { PlaceField } from '@kiezcoins/routine/PlaceField';
import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup, TextField } from '@kiezcoins/ui/components/Form';
import { NudgeArea, useNudge } from '@kiezcoins/ui/components/Nudge';
import { useLiveForm } from '@kiezcoins/ui/components/SaveMark';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';

const hhmm = (v: string) => v.trim().padStart(5, '0');
/** „28.12.“ */
const dayMonth = (d: Date) => `${d.getDate()}.${d.getMonth() + 1}.`;

/**
 * Ein Ort aus „Deine Orte“ anlegen oder ändern (Maria Arkadieff, 2026-12-30): Name, Ort, Tage und auf Wunsch
 * Uhrzeiten, zu denen die Person dort ist. Wie beim Zuhause wird nur ein auf 100 m gerundeter Punkt gespeichert; die
 * Adresse bleibt im Feld, bis die Seite zugeht. Ohne `?id=` legt die Seite einen neuen Ort an.
 * Anlegen mit „Speichern“; einen bestehenden Ort speichert die Seite live wie „Erinnerung bearbeiten“ (Maria Arkadieff,
 * 2026-12-30, „ja passt“): Textfelder beim Verlassen, Tage und Wahl sofort, danach „✓ Gespeichert“ an der Zeile.
 */
export default function Ort() {
  useLook();
  const goBack = useGoBack();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { loading, session } = useSession();
  const [place, setPlace] = useState<TravelPlace | null | undefined>(id ? undefined : null);
  useEffect(() => {
    if (id) loadPlaces().then((all) => setPlace(all.find((p) => p.id === id) ?? null));
  }, [id]);
  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  if (place === undefined) return null;
  if (id && !place) return <Redirect href="/orte" />;
  return (
    <SubScreen
      title={place?.name ?? 'Neuer Ort'}
      navigation="back"
      onLeadingPress={goBack}
      backLabel="Zurück zu Deinen Orten"
      column={DESKTOP_MENU_WIDTH}
    >
      <Form place={place} done={goBack} renamed={(name) => setPlace((p) => (p ? { ...p, name } : p))} />
    </SubScreen>
  );
}

/** `renamed`: der neue Name ist gespeichert, damit die Überschrift ihn zeigt */
function Form({ place, done, renamed }: { place: TravelPlace | null; done: () => void; renamed: (name: string) => void }) {
  const [name, setName] = useState(place?.name ?? '');
  const [address, setAddress] = useState('');
  const [days, setDays] = useState<number[]>(place?.weekdays ?? []);
  const [from, setFrom] = useState(place?.from ?? '');
  const [until, setUntil] = useState(place?.until ?? '');
  // Jede zweite Woche (Maria Arkadieff, 2026-12-30): Startet diese oder nächste Woche? Ein bestehender Ort zeigt die
  // Woche, in der er gerade gilt oder als Nächstes gilt.
  const thisMonday = mondayOf(new Date());
  const nextMonday = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() + 7);
  const [rhythm, setRhythm] = useState<1 | 2>(place?.everyOtherFrom ? 2 : 1);
  const [startsNext, setStartsNext] = useState(place?.everyOtherFrom ? !inWeek(place, thisMonday) : false);
  const [busy, setBusy] = useState(false);
  // Bestehender Ort: live speichern. Punkt des gespeicherten Orts, bis eine neue Adresse ihn ersetzt.
  const live = !!place;
  const [point, setPoint] = useState(place?.point ?? null);
  // Adresse, zu der `point` gehört: Live-Speichern sucht dieselbe Adresse nicht bei jedem Speichern neu
  const [pointOf, setPointOf] = useState('');
  const saves = useLiveForm(live);
  const { request: requestSave, autosave } = saves;

  const fromOk = !from.trim() || TIME.test(from.trim());
  const untilOk = !until.trim() || TIME.test(until.trim());
  const timesOk = fromOk && untilOk && !!from.trim() === !!until.trim() && (!from.trim() || hhmm(from) !== hhmm(until));
  const ready = name.trim().length > 0 && days.length > 0 && (!!place || address.trim().length >= 3) && timesOk;
  // Ein gesperrter Knopf zeigt, was fehlt, am Feld selbst (Nudge, Daria, 2026-10-21)
  const nameField = useNudge();
  const placeField = useNudge();
  const daysField = useNudge();
  const timesField = useNudge();
  const whyDisabled = () => {
    if (!name.trim()) nameField.nudge('Gib dem Ort einen Namen.');
    else if (!place && address.trim().length < 3) placeField.nudge('Trag ein, wo der Ort liegt.');
    else if (!days.length) daysField.nudge('Wähl die Tage, an denen Du dort bist.');
    else if (!timesOk) timesField.nudge('Prüf die Uhrzeiten.');
  };
  const flip = (d: number) => {
    setDays((all) => (all.includes(d) ? all.filter((x) => x !== d) : [...all, d].sort((a, b) => a - b)));
    requestSave('days');
  };


  // Schreibt den Stand der Felder; eine neue Adresse sucht vorher ihren Punkt. Gibt zurück, ob gespeichert ist.
  const write = async (): Promise<boolean> => {
    const typed = address.trim();
    const found = typed.length >= 3 && typed !== pointOf ? await placePoint(typed).catch(() => null) : point;
    if (!found) {
      Alert.alert(t('Hat nicht geklappt'), t('Diesen Ort finden wir nicht. Versuch es mit Straße und Ort.'));
      return false;
    }
    const ok = await savePlace({
      id: place?.id,
      name,
      point: found,
      weekdays: days.length ? days : undefined,
      everyOtherFrom: rhythm === 2 ? localDate(startsNext ? nextMonday : thisMonday) : undefined,
      from: from.trim() ? hhmm(from) : undefined,
      until: until.trim() ? hhmm(until) : undefined,
    });
    if (!ok) {
      Alert.alert(t('Hat nicht geklappt'), t('Der Ort ist nicht gespeichert.'));
      return false;
    }
    setPoint(found);
    setPointOf(typed);
    renamed(name.trim());
    return true;
  };

  const save = async () => {
    setBusy(true);
    const ok = await write();
    setBusy(false);
    if (ok) done();
  };

  // Woran Live-Speichern einen neuen Stand erkennt: Ist er unverändert, schreibt es nichts
  const snapshot = JSON.stringify([name.trim(), address.trim(), days, from.trim(), until.trim(), rhythm, startsNext]);

  const remove = async () => {
    if (!place) return;
    if (!(await removePlace(place.id))) return Alert.alert(t('Hat nicht geklappt'), t('Der Ort ist noch gespeichert.'));
    done();
  };

  return (
    <View style={styles.all}>
      <TextField nudge={nameField} {...autosave('name')} label="Name" placeholder={t('z. B. Arbeit')} value={name} onChangeText={setName} maxLength={40} />
      <View style={styles.place}>
        {place ? <Text style={styles.state}>{t('Der Ort ist gespeichert. Ein neuer Ort ersetzt ihn.')}</Text> : null}
        <NudgeArea nudge={placeField}>
          <PlaceField value={address} onChange={setAddress} {...autosave('place')} onPick={() => requestSave('place')} />
        </NudgeArea>
      </View>
      <NudgeArea nudge={daysField}>
        <FieldGroup label="Wann bist Du dort?" saveState={saves.mark('days')}>
          <ChipGroup>
            {WEEKDAYS.map((d, i) => (
              <Chip key={d} label={weekdayShort(i + 1)} selected={days.includes(i + 1)} onPress={() => flip(i + 1)} />
            ))}
          </ChipGroup>
        </FieldGroup>
      </NudgeArea>
      {/* Maria Arkadieff, 2026-12-30: Uhrzeit vor „Dieser Zeitplan gilt …“ */}
      {days.length ? (
        <NudgeArea nudge={timesField}>
          <View style={styles.times}>
            <View style={styles.time}>
              <TextField
                label="Von"
                {...autosave('from')}
                placeholder="Format 9:00"
                value={from}
                onChangeText={setFrom}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                error={fromOk ? undefined : 'Bitte so: 9:00'}
              />
            </View>
            <View style={styles.time}>
              <TextField
                label="Bis"
                {...autosave('until')}
                placeholder="Format 17:00"
                value={until}
                onChangeText={setUntil}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                error={!untilOk ? 'Bitte so: 17:00' : fromOk && !!from.trim() !== !!until.trim() ? 'Von und bis gehören zusammen' : undefined}
              />
            </View>
          </View>
        </NudgeArea>
      ) : null}
      {/* Maria Arkadieff, 2026-12-30: „Dieser Zeitplan gilt …“ ersetzt „Wie oft?“ */}
      {days.length ? (
        <FieldGroup label="Dieser Zeitplan gilt …" saveState={saves.mark('rhythm')}>
          <ChipGroup>
            <Chip label="Jede Woche" selected={rhythm === 1} onPress={() => saves.choose('rhythm', setRhythm)(1)} />
            <Chip label="Jede zweite Woche" selected={rhythm === 2} onPress={() => saves.choose('rhythm', setRhythm)(2)} />
          </ChipGroup>
        </FieldGroup>
      ) : null}
      {days.length && rhythm === 2 ? (
        <FieldGroup label="Ab welcher Woche?" saveState={saves.mark('week')}>
          <ChipGroup>
            <Chip label={t('Diese Woche · ab {date}', { date: dayMonth(thisMonday) })} selected={!startsNext} onPress={() => saves.choose('week', setStartsNext)(false)} />
            <Chip label={t('Nächste Woche · ab {date}', { date: dayMonth(nextMonday) })} selected={startsNext} onPress={() => saves.choose('week', setStartsNext)(true)} />
          </ChipGroup>
        </FieldGroup>
      ) : null}
      {live ? saves.element({ ready, snapshot, write }) : <Button label="Speichern" disabled={!ready} whyDisabled={whyDisabled} busy={busy} onPress={() => void save()} />}
      {place ? <Button label="Ort entfernen" variant="secondary" onPress={() => void remove()} /> : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    all: { gap: space[24] },
    place: { gap: space[8] },
    state: { ...text.body, color: color.text.primary },
    times: { flexDirection: 'row', gap: space[16] },
    time: { flex: 1 },
  }),
);
