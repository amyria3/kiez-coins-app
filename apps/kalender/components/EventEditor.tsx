import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { untilAfter, type FoundEvent } from '@kiezcoins/daten/data/messageEvents';
import { addDays, dateIssue, localDate, parseDate, TIME } from '@kiezcoins/daten/data/reminders';
import { PlaceField } from '@kiezcoins/routine/PlaceField';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup, TextField } from '@kiezcoins/ui/components/Form';
import { space } from '@kiezcoins/ui/theme/tokens';

type Day = 'today' | 'tomorrow' | 'other';

const dayOf = (onDate: string): Day => (onDate <= localDate() ? 'today' : onDate === localDate(addDays(1)) ? 'tomorrow' : 'other');
const dotted = (onDate: string) => {
  const [y, m, d] = onDate.split('-');
  return `${d}.${m}.${y}`;
};

/** Was einem erkannten Termin fehlt: Ort oder Tätigkeit (der Titel „Termin“ ist der Notbehelf der Deutung) */
export function missingOf(e: FoundEvent): ('place' | 'title')[] {
  return [...(e.place?.trim() ? [] : (['place'] as const)), ...(e.title.trim() && e.title !== 'Termin' ? [] : (['title'] as const))];
}

/** Vollständig: Tag (hat jeder erkannte Termin), Ort und Tätigkeit (Maria Arkadieff, 2026-12-30) */
export const complete = (e: FoundEvent) => missingOf(e).length === 0;

/**
 * Termin aus einer Nachricht direkt auf der Seite bearbeiten, ohne Umweg über das Formular (Maria Arkadieff,
 * 2026-12-30: „ich sollte direkt hier den Termin bearbeiten können“). Ist der Termin vollständig, öffnet „Bearbeiten“
 * die Felder, sonst sind sie gleich offen. Felder wie in „Neuer Termin“: „Ich will …“, „Wann?“, „Uhrzeit“, „Ort“ mit
 * Vorschlägen aus OpenStreetMap. `resolvedPlace` (erster Treffer der Ortssuche) ersetzt den Ort aus der Nachricht,
 * solange niemand ihn geändert hat.
 */
export function EventEditor({ event: guess, resolvedPlace, busy, onSave, onCancel }: { event: FoundEvent; resolvedPlace?: string; busy?: boolean; onSave: (e: FoundEvent) => void; onCancel?: () => void }) {
  const [title, setTitle] = useState(guess.title === 'Termin' ? '' : guess.title);
  const [day, setDay] = useState<Day>(dayOf(guess.onDate));
  const [date, setDate] = useState(dayOf(guess.onDate) === 'other' ? dotted(guess.onDate) : '');
  // Nur eine gültige Uhrzeit kommt ins Feld, sonst bleibt es leer
  const [time, setTime] = useState(guess.atTime && TIME.test(guess.atTime) ? guess.atTime : '');
  const [place, setPlace] = useState(resolvedPlace ?? guess.place ?? '');
  const [tried, setTried] = useState(false);
  const placeTouched = useRef(false);

  useEffect(() => {
    if (resolvedPlace && !placeTouched.current) setPlace(resolvedPlace);
  }, [resolvedPlace]);

  const onDate = day === 'today' ? localDate() : day === 'tomorrow' ? localDate(addDays(1)) : parseDate(date);
  const timeOk = !time.trim() || TIME.test(time.trim());
  const titleOk = !!title.trim();
  const issue = day === 'other' ? dateIssue(date) : null;

  const save = () => {
    setTried(true);
    if (!titleOk || !timeOk || !onDate) return;
    const at = time.trim() ? time.trim().padStart(5, '0') : '';
    onSave({
      ...guess,
      title: title.trim(),
      onDate,
      atTime: at || undefined,
      untilTime: at ? untilAfter(guess, at) : undefined,
      place: place.trim() || undefined,
    });
  };

  return (
    <View style={styles.all}>
      <TextField label="Ich will …" value={title} onChangeText={setTitle} maxLength={60} required error={tried && !titleOk ? 'Schreib, was Du vorhast.' : undefined} />
      <FieldGroup label="Wann?">
        <ChipGroup>
          <Chip label="Heute" selected={day === 'today'} onPress={() => setDay('today')} />
          <Chip label="Morgen" selected={day === 'tomorrow'} onPress={() => setDay('tomorrow')} />
          <Chip label="Datum" selected={day === 'other'} onPress={() => setDay('other')} />
        </ChipGroup>
      </FieldGroup>
      {day === 'other' ? (
        <TextField
          label="Datum"
          placeholder="z. B. 2.12. oder 2.12.2026"
          value={date}
          onChangeText={setDate}
          keyboardType="numbers-and-punctuation"
          maxLength={10}
          error={issue === 'past' ? 'Dieser Tag ist schon vorbei.' : tried && !onDate ? 'Dieses Datum ist ungültig. Bitte so: 2.12. oder 2.12.2026' : undefined}
        />
      ) : null}
      <TextField label="Uhrzeit" placeholder="Format 9:00" value={time} onChangeText={setTime} keyboardType="numbers-and-punctuation" maxLength={5} error={timeOk ? undefined : 'Bitte so: 9:00'} />
      <PlaceField
        value={place}
        onChange={(p) => {
          placeTouched.current = true;
          setPlace(p);
        }}
      />
      <View style={styles.actions}>
        <Button label="Speichern" variant="secondary" busy={busy} onPress={save} />
        {onCancel ? <Button label="Abbrechen" variant="ghost" onPress={onCancel} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: space[16] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8], marginTop: space[8] },
});
