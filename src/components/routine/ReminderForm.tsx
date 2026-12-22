import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { Button } from '../Button';
import { FieldGroup, Notice, QuestionHint } from '../Content';
import { Chip, ChipGroup, TextField } from '../Form';
import { NudgeArea, useNudge } from '../Nudge';
import { ReminderExtrasFields, type Extras } from '../ReminderExtras';
import { kindOfTimes, TimeChoice, timesOf, timesReady, type TimeKind } from './TimeChoice';
import { RemindChoice } from './RemindChoice';
import { useStore } from '../../data/store';
import { WEEKDAYS, weekdayShort } from '../../data/katerRoutine';
import { addDays, createReminder, dateIssue, datePartial, END_OF_DAY, isUndated, loadReminders, localDate, parseDate, parseUntil, replaceReminder, TIME } from '../../data/reminders';
import { loadStacks, type Stack } from '../../data/stacks';
import { useDayAgendaText } from './dayAgendaText';
import { useReduceMotion } from './shared';
import { noStack, pickOf, pickReady, StackChoice, stackIdOf, type StackPick } from './stacks';
import { themed, space } from '../../theme/tokens';

/**
 * Formular für neue und bestehende Erinnerungen. Mit `editId` lädt es die Erinnerung und speichert sie über
 * `replaceReminder`; alle Felder wie beim Anlegen, auch die Art (Daria, 2026-11-16).
 */
export function ReminderForm({
  editId,
  copyOf,
  day: tag,
  stack: stackParam,
  onSaved,
  shell,
  autoFocus = true,
}: {
  editId?: string;
  /** Kopie einer Karte (Daria, 2026-11-13): id der Karte, das Formular übernimmt ihre Angaben */
  copyOf?: string;
  /** Aus dem Kalender: einmal an diesem Tag (`YYYY-MM-DD`) */
  day?: string;
  /** „Aufgabe hinzufügen“ auf einem Stapel (Daria, 2026-11-30): dieser Stapel, ohne Datum vorgewählt */
  stack?: string;
  onSaved: () => void;
  /** „Ich will …“ beim Öffnen im Fokus. Die Spalte am Desktop setzt ihn selbst, wenn das Formular angekommen ist. */
  autoFocus?: boolean;
  /** Rahmen um das Formular: Seite mit Leiste unten oder Spalte am Desktop */
  shell: (parts: { fields: ReactNode; save: ReactNode; copyOfWant?: string }) => ReactNode;
}) {
  const [missing, setMissing] = useState(false);
  const [want, setWant] = useState('');
  // Kopie: Titel der Ursprungskarte für den Seitentitel „Kopie von …“ (Daria, 2026-11-30)
  const [copyOfWant, setCopyOfWant] = useState<string | undefined>();
  const [description, setDescription] = useState('');
  // Ort, Telefon, Link (Daria, 2026-11-13)
  const [extras, setExtras] = useState<Extras>({ place: '', phone: '', link: '' });
  const [mode, setMode] = useState<'once' | 'week' | 'days'>('once');
  // „Irgendwann“: einmalig ohne Datum (Daria, 2026-11-30: „To-dos mit Fälligkeit oder ohne“)
  const [day, setDay] = useState<'today' | 'tomorrow' | 'other' | 'someday'>('today');
  // Stapel (Daria, 2026-11-30). `null`: nicht geladen (ohne Netz), dann fehlen Zeile und „Irgendwann“.
  const [stacks, setStacks] = useState<Stack[] | null>(null);
  const [pick, setPick] = useState<StackPick>(noStack);
  const [date, setDate] = useState('');
  const [dateFocused, setDateFocused] = useState(false);
  // Standard: ohne Uhrzeit (Daria, 2026-11-14). Gilt für einmalige und feste Tage (Daria, 2026-11-16).
  const [timeKind, setTimeKind] = useState<TimeKind>('none');
  const [from, setFrom] = useState('');
  // Termin an einem Tag: Pflicht oder optional (Daria, 2026-11-10)
  const [required, setRequired] = useState(true);
  const [until, setUntil] = useState('');
  // Mitteilung vorher (Maria, 2026-12-21): `null` folgt dem Standard der Art (1 Stunde vor „um“, 3 Stunden vor „bis“)
  const [remind, setRemind] = useState<number | null>(null);
  const { profile } = useStore();
  const [perWeek, setPerWeek] = useState(3);
  // Lieblingstag, freiwillig (Daria, 2026-11-16)
  const [preferredDay, setPreferredDay] = useState<number | undefined>();
  const [days, setDays] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Grauer Speichern-Button zeigt aufs erste Feld, das noch fehlt (Daria, 2026-11-13: sonst passiert beim Tippen nichts)
  const wantField = useNudge();
  const dateField = useNudge();
  const fromField = useNudge();
  const untilField = useNudge();
  const daysField = useNudge();

  useEffect(() => {
    let live = true;
    loadStacks().then((s) => live && setStacks(s), () => {});
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!stackParam) return;
    setMode('once');
    setDay('someday');
    setPick(pickOf(stackParam));
  }, [stackParam]);

  // Kopie einer Karte (Daria, 2026-11-13): `von` ist die id; das Formular übernimmt Titel, Beschreibung, Zeit,
  // Ort, Telefon und Link. Liegt der Tag in der Vergangenheit, steht „Heute“ da.
  // Aus dem Kalender: einmal an diesem Tag (Daria, 2026-11-14)
  useEffect(() => {
    if (!tag || !/^\d{4}-\d{2}-\d{2}$/.test(tag)) return;
    setMode('once');
    if (tag <= localDate()) setDay('today');
    else if (tag === localDate(addDays(1))) setDay('tomorrow');
    else {
      const [y, m, d] = tag.split('-');
      setDay('other');
      setDate(`${d}.${m}.${y}`);
    }
  }, [tag]);
  const source = editId ?? copyOf;
  useEffect(() => {
    if (!source) return;
    let live = true;
    loadReminders().then((list) => {
      const r = list?.find((x) => x.id === source);
      if (live && !r && editId) setMissing(true);
      if (!live || !r) return;
      setWant(r.want);
      if (!editId) setCopyOfWant(r.want);
      setDescription(r.description ?? '');
      setExtras({ place: r.place ?? '', phone: r.phone ?? '', link: r.link ?? '' });
      setTimeKind(kindOfTimes(r.atTime, r.untilTime));
      setFrom(r.atTime ?? '');
      setUntil(r.untilTime ?? '');
      setPick(pickOf(r.stackId));
      setRemind(r.remindBefore ?? null);
      if (isUndated(r)) {
        setMode('once');
        setDay('someday');
      } else if (r.onDate && !r.atTime && r.untilTime === END_OF_DAY) {
        // Frist bis zu einem Tag: steht als Tag im Feld „Bis“
        const [, m, d] = r.onDate.split('-');
        setMode('once');
        setDay('today');
        setUntil(`${d}.${m}.`);
        setRequired(r.required !== false);
      } else if (r.onDate) {
        setMode('once');
        const today = localDate();
        const tomorrow = localDate(addDays(1));
        // Kopie: vergangener Tag wird „Heute“. Bearbeiten: der Tag bleibt, wie er ist.
        if (r.onDate === today || (!editId && r.onDate < today)) setDay('today');
        else if (r.onDate === tomorrow) setDay('tomorrow');
        else {
          const [y, m, d] = r.onDate.split('-');
          setDay('other');
          setDate(`${d}.${m}.${y}`);
        }
        setRequired(r.required !== false);
      } else if (r.weekdays?.length) {
        setMode('days');
        setDays(r.weekdays);
      } else {
        setMode('week');
        setPerWeek(r.perWeek ?? 1);
        setPreferredDay(r.preferredDay);
      }
    });
    return () => {
      live = false;
    };
  }, [source, editId]);

  // „Bis“ mit Tag (Daria, 2026-11-16): Der Tag dort ist die Frist, „Wann?“ zählt dann nicht.
  const someday = mode === 'once' && day === 'someday';
  const untilParts = mode === 'once' && !someday && timeKind === 'until' ? parseUntil(until) : null;
  const onDate =
    untilParts?.date ?? (day === 'today' ? localDate() : day === 'tomorrow' ? localDate(addDays(1)) : parseDate(date));
  // Was am gewählten Datum schon ansteht (Daria, 2026-11-26), nur beim Feld „Datum“
  const dayText = useDayAgendaText(mode === 'once' && day === 'other' ? parseDate(date) : null, editId);
  // Fehler im Datum erst, wenn die Eingabe fertig ist: beim Tippen von „2.“ noch keine Meldung (Daria, 2026-11-26)
  const issue = dateIssue(date);
  const dateError =
    !issue || (dateFocused && datePartial(date))
      ? undefined
      : issue === 'past'
        ? 'Dieser Tag ist schon vorbei.'
        : 'Das Datum verstehe ich nicht. Bitte so: 2.12. oder 2.12.2026';
  const timeReady = timesReady(timeKind, from, until, mode === 'once');
  // „Erinnerung vorher?“ nur bei einer Uhrzeit (eine Frist bis zu einem Tag steht im Tagesplan um 8:00) und nur
  // mit Push an: untergeordnete Einstellungen verschwinden, wenn die übergeordnete aus ist (Maria, 2026-12-20)
  const clockUntil = timeKind === 'until' && (mode === 'once' ? !!untilParts?.time : true);
  const remindShown =
    profile.push && !someday && mode !== 'week' && (timeKind === 'at' || timeKind === 'range' || clockUntil);
  const ready =
    want.trim().length > 0 &&
    pickReady(pick) &&
    (someday || (mode === 'once' ? !!onDate && timeReady : mode === 'week' || (days.length > 0 && timeReady)));

  const save = async () => {
    setBusy(true);
    setFailed(false);
    // Stapel nur bei einmaligen; ein neuer entsteht erst beim Speichern. Ohne Stapel-Tabelle bleibt die Spalte unberührt.
    const stackId = stacks && mode === 'once' ? await stackIdOf(pick) : stacks ? null : undefined;
    if (stackId === false) {
      setBusy(false);
      setFailed(true);
      return;
    }
    // Neu angelegt: Beim nächsten Versuch nicht noch einmal anlegen
    if (stackId && pick.creating) setPick(pickOf(stackId));
    const input = {
      want: want.trim().replace(/^ich will\s+/i, ''),
      description,
      ...extras,
      undated: someday,
      stackId,
      onDate: mode === 'once' && !someday ? onDate ?? undefined : undefined,
      ...(mode === 'week' || someday
        ? {}
        : untilParts
          ? { atTime: undefined, untilTime: (untilParts.time ?? END_OF_DAY).padStart(5, '0') }
          : timesOf(timeKind, from, until)),
      required: mode === 'once' ? required : undefined,
      perWeek: mode === 'week' ? perWeek : undefined,
      preferredDay: mode === 'week' ? preferredDay : undefined,
      weekdays: mode === 'days' ? days : undefined,
      ...(remindShown ? { remindBefore: remind } : {}),
    };
    const ok = editId ? await replaceReminder(editId, input) : await createReminder(input);
    setBusy(false);
    if (ok) onSaved();
    else setFailed(true);
  };

  const whyDisabled = () => {
    if (busy) return;
    if (!want.trim()) return wantField.nudge('Schreib, was Du vorhast.');
    if (someday) return;
    if (mode === 'once' && !onDate) return dateField.nudge('Gib ein Datum ein, z. B. 24.12.');
    if (mode === 'days' && !days.length) return daysField.nudge('Wähl mindestens einen Tag.');
    if (mode !== 'week') {
      if ((timeKind === 'at' || timeKind === 'range') && !TIME.test(from.trim())) return fromField.nudge('Gib eine Uhrzeit ein, z. B. 9:00.');
      if (mode === 'once' && timeKind === 'until' && !untilParts) return untilField.nudge('Gib eine Uhrzeit oder einen Tag ein, z. B. 18:00 oder 22.11.');
      if ((timeKind === 'until' || timeKind === 'range') && mode !== 'once' && !TIME.test(until.trim())) return untilField.nudge('Gib eine Uhrzeit ein, z. B. 18:00.');
      if (timeKind === 'range' && !TIME.test(until.trim())) return untilField.nudge('Gib eine Uhrzeit ein, z. B. 18:00.');
    }
  };

  const toggleDay = (d: number) => {
    daysField.clear();
    setDays((all) => (all.includes(d) ? all.filter((x) => x !== d) : [...all, d]));
  };

  const fields = (
    <>
      <TextBlock
        left={(field) => (
          <>
            <TextField label="Ich will …" placeholder="joggen gehen" value={want} onChangeText={setWant} maxLength={60} required autoFocus={autoFocus && !editId} nudge={wantField} {...field} />
            <ReminderExtrasFields value={extras} onChange={setExtras} field={field} />
          </>
        )}
        right={(field) => <TextField label="Beschreibung" value={description} onChangeText={setDescription} maxLength={500} multiline fill {...field} />}
      />
      {/* Erklärungen als Dialog mit Blasen statt als Hilfetext (Daria, 2026-11-10) */}
      <QuestionHint
        question="Wofür ist die Beschreibung?"
        answer="Für Deine Me-Challenge: Postest Du nach dem Erledigen eine, steht die Beschreibung dort als Vorher-Text. Das Feld ist freiwillig."
      />
      <FieldGroup label="Wie oft?">
        <ChipGroup>
          <Chip label="Einmal" selected={mode === 'once'} onPress={() => setMode('once')} />
          <Chip label="x-mal pro Woche" selected={mode === 'week'} onPress={() => setMode('week')} />
          <Chip label="An festen Tagen" selected={mode === 'days'} onPress={() => setMode('days')} />
        </ChipGroup>
      </FieldGroup>
      {mode === 'once' ? (
        <>
          <FieldGroup label="Wann?">
            <ChipGroup>
              <Chip label="Heute" selected={day === 'today'} onPress={() => setDay('today')} />
              <Chip label="Morgen" selected={day === 'tomorrow'} onPress={() => setDay('tomorrow')} />
              {/* „Oder an einem bestimmten Datum“ (Daria, 2026-11-10) */}
              <Chip label="Datum" selected={day === 'other'} onPress={() => setDay('other')} />
              {/* Ohne Datum (Daria, 2026-11-30), nur mit Stapel-Tabelle: Davor kannte die Datenbank das nicht */}
              {stacks ? <Chip label="Irgendwann" selected={day === 'someday'} onPress={() => setDay('someday')} /> : null}
            </ChipGroup>
          </FieldGroup>
          {day === 'other' ? (
            <TextField
              label="Datum"
              placeholder="z. B. 2.12. oder 2.12.2026"
              value={date}
              onChangeText={setDate}
              onFocus={() => setDateFocused(true)}
              onBlur={() => setDateFocused(false)}
              keyboardType="numbers-and-punctuation"
              maxLength={10}
              nudge={dateField}
              error={dateError}
              helperText={dayText}
            />
          ) : null}
          {/* Irgendwann: ohne Uhrzeit und ohne Verbindlichkeit, es gibt keinen Zeitpunkt, an dem sie fällig wäre */}
          {someday ? null : (
            <>
              <TimeChoice
                kind={timeKind}
                onKind={setTimeKind}
                from={from}
                onFrom={setFrom}
                until={until}
                onUntil={setUntil}
                fromNudge={fromField}
                untilNudge={untilField}
                withDate
              />
              {remindShown ? <RemindChoice kind={timeKind} value={remind} onChange={setRemind} /> : null}
              <FieldGroup label="Wie verbindlich?">
                <ChipGroup>
                  <Chip label="Pflicht" selected={required} onPress={() => setRequired(true)} />
                  <Chip label="Optional" selected={!required} onPress={() => setRequired(false)} />
                </ChipGroup>
              </FieldGroup>
            </>
          )}
          {/* Stapel (Daria, 2026-11-30): nur einmalige, freiwillig */}
          {stacks ? (
            <FieldGroup label="Stapel (optional)">
              <StackChoice stacks={stacks} value={pick} onChange={setPick} />
            </FieldGroup>
          ) : null}
        </>
      ) : mode === 'week' ? (
        <>
          <FieldGroup label="Mal pro Woche">
            <ChipGroup>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <Chip key={n} label={`${n}×`} selected={perWeek === n} onPress={() => setPerWeek(n)} />
              ))}
            </ChipGroup>
          </FieldGroup>
          {/* Bis zum Lieblingstag steht die Aufgabe hinten; nochmal tippen nimmt ihn weg (Daria, 2026-11-16) */}
          <FieldGroup label="Am liebsten am (optional)">
            <ChipGroup>
              {WEEKDAYS.map((d, i) => (
                <Chip
                  key={d}
                  label={weekdayShort(i + 1)}
                  selected={preferredDay === i + 1}
                  onPress={() => setPreferredDay((p) => (p === i + 1 ? undefined : i + 1))}
                />
              ))}
            </ChipGroup>
          </FieldGroup>
        </>
      ) : (
        <>
          <NudgeArea nudge={daysField}>
            <FieldGroup label="An welchen Tagen?">
              <ChipGroup>
                {WEEKDAYS.map((d, i) => (
                  <Chip key={d} label={weekdayShort(i + 1)} selected={days.includes(i + 1)} onPress={() => toggleDay(i + 1)} />
                ))}
              </ChipGroup>
            </FieldGroup>
          </NudgeArea>
          <FieldGroup label="Uhrzeit">
            <TimeChoice
              kind={timeKind}
              onKind={setTimeKind}
              from={from}
              onFrom={setFrom}
              until={until}
              onUntil={setUntil}
              fromNudge={fromField}
              untilNudge={untilField}
            />
          </FieldGroup>
          {remindShown ? <RemindChoice kind={timeKind} value={remind} onChange={setRemind} /> : null}
        </>
      )}
      {missing ? <Notice variant="warning" message="Diese Erinnerung gibt es nicht mehr." /> : null}
      {/* Sichtbarkeit: vorerst nur für Dich (Annahme zu Frage 5, Daria, 2026-11-10: „lustig wie bei Duolingo“) */}
      <QuestionHint question="Wer sieht meine Erinnerungen?" answer="Nur Du und der Kater. Er kann schweigen. Meistens. Schreibst Du dem KI-Kater, bekommt Anthropic die Aufgaben und Termine, die er dafür braucht, und löscht sie in der Regel nach 30 Tagen." />
      {failed ? <Notice variant="warning" message="Nicht gespeichert. Das liegt bei uns, nicht an Dir." /> : null}
    </>
  );
  return shell({ copyOfWant, fields, save: <Button label="Speichern" onPress={save} busy={busy} disabled={!ready} whyDisabled={whyDisabled} /> });
}


type FieldHooks = { onFocus: () => void; onBlur: () => void; truncate: boolean };

/**
 * Anteil der linken Spalte: Beschreibung im Fokus, sonst halb und halb. Ein Feld links bekommt keinen Platz dazu: Die
 * Beschreibung bräche in der schmalen Spalte am Desktop sonst mitten im Wort um.
 */
const LEFT_SHARE = { right: 0.34, none: 0.5, left: 0.5 };
const GROW_MS = 280;

/**
 * Text der Erinnerung dicht (Daria, 2026-11-30: „Ich will, Ort, Telefon können untereinander rücken und Beschreibung
 * kann rechts stehen, fange ich mit der Beschreibung an, wächst das Feld (animiert) und die anderen schrumpfen,
 * überflüssiger Input truncate“). Links „Ich will …“, Ort, Telefon, Link untereinander, rechts die Beschreibung so hoch
 * wie die vier. Im Fokus wird die Beschreibung breiter, die Felder links schmaler; ohne Fokus kürzen sie zu langen
 * Text mit „…“.
 * Siblings rücken enger zusammen (12) als der Block zum Rest des Formulars (16).
 */
function TextBlock({ left, right }: { left: (field: FieldHooks) => ReactNode; right: (field: FieldHooks) => ReactNode }) {
  const reduce = useReduceMotion();
  const [side, setSide] = useState<'left' | 'right' | 'none'>('none');
  const share = useRef(new Animated.Value(LEFT_SHARE.none)).current;
  // Fokuswechsel von links nach rechts: erst Blur, dann Fokus. Kurz warten, damit die Spalten nicht zur Mitte zucken.
  const blurTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(blurTimer.current), []);
  useEffect(() => {
    const anim = Animated.timing(share, {
      toValue: LEFT_SHARE[side],
      duration: reduce ? 0 : GROW_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [side, share, reduce]);
  const hooks = (mine: 'left' | 'right'): FieldHooks => ({
    onFocus: () => {
      clearTimeout(blurTimer.current);
      setSide(mine);
    },
    onBlur: () => {
      clearTimeout(blurTimer.current);
      blurTimer.current = setTimeout(() => setSide('none'), 60);
    },
    truncate: true,
  });
  return (
    <View style={blockStyles.row}>
      <Animated.View style={[blockStyles.col, { flexGrow: share }]}>{left(hooks('left'))}</Animated.View>
      <Animated.View style={[blockStyles.col, { flexGrow: Animated.subtract(1, share) }]}>{right(hooks('right'))}</Animated.View>
    </View>
  );
}

const blockStyles = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', gap: space[12] },
  // Breite nur aus dem Anteil, nie aus dem Inhalt: Lange Eingaben schieben die Spalte nicht auf
  col: { flexBasis: 0, flexShrink: 1, minWidth: 0, gap: space[12] },
}));
