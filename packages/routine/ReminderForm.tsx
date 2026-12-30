import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Button } from '@kiezcoins/ui/components/Button';
import { useLiveForm } from '@kiezcoins/ui/components/SaveMark';
import { FieldGroup, Notice, QuestionHint } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup, SwitchRow, TextField } from '@kiezcoins/ui/components/Form';
import { NudgeArea, useNudge } from '@kiezcoins/ui/components/Nudge';
import { ReminderExtrasFields, type Extras } from './ReminderExtras';
import { reported, TravelFields, useTravel } from './TravelFields';
import { NoteField } from './NoteField';
import { kindOfTimes, TimeChoice, timesOf, timesReady, type TimeKind } from './TimeChoice';
import { RemindChoice } from './RemindChoice';
import { DaytimeField, DurationField, NO_PLAN } from './PlanFields';
import { useAccount } from '@kiezcoins/daten/lib/account';
import { WEEKDAYS, weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { addDays, type Daytime, type ReminderPlan, createReminder, dateIssue, datePartial, END_OF_DAY, isUndated, loadReminders, localDate, parseDate, parseUntil, replaceReminder, TIME } from '@kiezcoins/daten/data/reminders';
import { endAfter, maxOf, planWithMax } from '@kiezcoins/daten/data/reminderPlan';
import { loadStacks, type Stack } from '@kiezcoins/daten/data/stacks';
import { useDayAgendaText } from './dayAgendaText';
import { atLocal, useEntryBefore } from './entryBefore';
import { useReduceMotion } from '@kiezcoins/ui/lib/reduceMotion';
import { noStack, pickOf, pickReady, StackChoice, stackIdOf, type StackPick } from '@kiezcoins/routine/StackChoice';
import { themed, space } from '@kiezcoins/ui/theme/tokens';
import { loadGroupEntries, saveGroupEntry } from '@kiezcoins/daten/data/groupCalendar';
import { errorText } from '@kiezcoins/daten/lib/errors';
import { t } from '@kiezcoins/sprache/texts';
import { editableCalendars } from '@kiezcoins/daten/data/groupCalendars';

/** Zuletzt gewählter Kalender beim Anlegen (Plan „Kalender gemeinsam nutzen“: „Vorbelegt ist der zuletzt gewählte“) */
const LAST_CALENDAR = 'kalender.zuletzt';

/** Übliche Längen einer Me-Challenge; eine geladene andere Dauer bleibt, bis man eine Wahl tippt */
const CHALLENGE_DAYS = [7, 14, 21, 30];

/**
 * Formular für neue und bestehende Erinnerungen. Mit `editId` lädt es die Erinnerung und speichert sie über
 * `replaceReminder`; alle Felder wie beim Anlegen, auch die Art (Daria, 2026-11-16).
 *
 * Bearbeiten speichert live (Maria Arkadieff, 2026-12-24: „Ja!“ zu „Erinnerung oder Termin bearbeiten auch live
 * speichern?“; Regel „So speichern Formulare“ in design/UX_UI_Regeln.md): Ein Textfeld speichert beim Verlassen, eine
 * Wahl (Chip) sofort, daneben steht „✓ Gespeichert“. Solange etwas fehlt (z. B. „An festen Tagen“ ohne Tag), bleibt
 * der gespeicherte Stand; die Meldung am Feld sagt, was fehlt. Wer die Seite verlässt, dem speichert sie den Rest.
 * Anlegen behält den Knopf „Speichern“.
 */
/** Vorschlag für „Feste Uhrzeit“: `habit`, wenn er aus Deinen Haken kommt, sonst aus einer freien Zeit */
export type SuggestedTime = { time: string; habit: boolean };
export type SuggestTime = (q: { day: string; id?: string; minutes?: number; daytimes: Daytime[] }) => SuggestedTime | null;

export function ReminderForm({
  editId,
  groupEditId,
  copyOf,
  day: tag,
  stack: stackParam,
  habit = false,
  prefill,
  withTravel = false,
  suggestTime,
  onSaved,
  onChanged,
  shell,
  autoFocus = true,
  belowTimes,
  estimateDuration,
}: {
  editId?: string;
  /**
   * Eintrag eines gemeinsamen Kalenders bearbeiten (Maria, 2026-12-28). Er bleibt in seinem Kalender: Verschieben
   * zwischen eigenem und gemeinsamem Kalender ist bewusst nicht vorgesehen (Plan „Kalender gemeinsam nutzen“).
   */
  groupEditId?: string;
  /** Kopie einer Karte (Daria, 2026-11-13): id der Karte, das Formular übernimmt ihre Angaben */
  copyOf?: string;
  /** Aus dem Kalender: einmal an diesem Tag (`YYYY-MM-DD`) */
  day?: string;
  /** „Aufgabe hinzufügen“ auf einem Stapel (Daria, 2026-11-30): dieser Stapel, ohne Datum vorgewählt */
  stack?: string;
  /**
   * „Neues Habit“ (Kalender, Ansicht Habits und Stats): „x-mal pro Woche“ vorgewählt, im eigenen Kalender. Ohne das
   * öffnete der Knopf „Neues Habit“ ein Formular mit „Einmal“ (Prüfung 2026-12-30).
   */
  habit?: boolean;
  /**
   * Vorlage für einen neuen Termin, z. B. aus einer weitergeleiteten Nachricht (Kalender, 2026-12-29): Titel,
   * Beschreibung, Tag, Uhrzeit, Ort und Link stehen schon im Formular, die Person ändert und speichert.
   */
  prefill?: { want: string; description?: string; onDate?: string; atTime?: string; untilTime?: string; place?: string; link?: string };
  /** Fahrzeit (Blatt G): nur im Kalender, der sie zeigt; KiezCoins zeigt sie (noch) nicht */
  withTravel?: boolean;
  /**
   * Kalender (Blatt I): Uhrzeit mit den drei Wahlen „Im Laufe des Tages / Feste Uhrzeit / Bis … Uhr“. Bei „Feste
   * Uhrzeit“ schlägt der Kalender eine Uhrzeit vor, aus Deinen Haken und den freien Zeiten des Tages.
   */
  suggestTime?: SuggestTime;
  /** `day`: Tag des gespeicherten Eintrags (JJJJ-MM-TT), wenn er einmalig an einem Tag liegt, sonst `undefined` */
  onSaved: (day?: string) => void;
  /**
   * Nach jedem gelungenen Live-Speichern beim Bearbeiten, auch beim Verlassen: So lädt die Liste daneben den neuen
   * Stand (Maria Arkadieff, 2026-12-30: „die Adresse links ist nicht synchron“, links stand noch der zuerst getippte Ort)
   */
  onChanged?: () => void;
  /**
   * Unter „Von“ und „Bis“ (bei „von … bis“) oder unter der geschätzten Dauer (bei „Feste Uhrzeit“): z. B. der Kalender mit „In dieser Zeit Apps sperren“ (Maria Arkadieff,
   * 2026-12-28). `days`: Wochentage 1 Montag bis 7 Sonntag, einmalig der Tag des Datums. KiezCoins gibt nichts mit.
   */
  belowTimes?: (entry: { want: string; from: string; until: string; days: number[] }) => ReactNode;
  /**
   * Dauer mit Claude schätzen (Kalender, Maria Arkadieff, 2026-12-30): nur gesetzt, wenn die Person es eingeschaltet
   * hat. Beim Anlegen wählt das Formular nach einer Pause im Titel die geschätzte Dauer vor, solange die Person keine
   * Dauer selbst gewählt hat. `null`: keine Schätzung, das Feld bleibt, wie es ist. KiezCoins gibt nichts mit.
   */
  estimateDuration?: (title: string) => Promise<number | null>;
  /** „Ich will …“ beim Öffnen im Fokus. Die Spalte am Desktop setzt ihn selbst, wenn das Formular angekommen ist. */
  autoFocus?: boolean;
  /** Rahmen um das Formular: Seite mit Leiste unten oder Spalte am Desktop */
  /** `entryKind`: was der Eintrag gerade ist, für den Titel beim Bearbeiten („Aufgabe bearbeiten“, Koordinator, 2026-12-30);
   * beim Bearbeiten erst, wenn der Eintrag geladen ist, damit kein falsches Wort aufblitzt */
  shell: (parts: { fields: ReactNode; save: ReactNode; copyOfWant?: string; entryKind?: 'termin' | 'aufgabe' | 'habit' }) => ReactNode;
}) {
  const [missing, setMissing] = useState(false);
  const [want, setWant] = useState('');
  // Kopie: Titel der Ursprungskarte für den Seitentitel „Kopie von …“ (Daria, 2026-11-30)
  const [copyOfWant, setCopyOfWant] = useState<string | undefined>();
  const [description, setDescription] = useState('');
  // Ort, Telefon, Link (Daria, 2026-11-13)
  const [extras, setExtras] = useState<Extras>({ place: '', phone: '', link: '' });
  const [mode, setMode] = useState<'once' | 'week' | 'days'>(habit ? 'week' : 'once');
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
  // Vorgeschlagene Uhrzeit (Blatt I): Der Hinweis steht, bis Du sie änderst
  const [suggested, setSuggested] = useState<SuggestedTime | null>(null);
  // Mitteilung vorher (Maria, 2026-12-21): `null` folgt dem Standard der Art (1 Stunde vor „um“, 3 Stunden vor „bis“)
  const [remind, setRemind] = useState<number | null>(null);
  const { push, groups: allGroups, userId: currentUserId, users } = useAccount();
  // Kalender (Maria, 2026-12-28): „Mein Kalender“ (null) oder ein gemeinsamer. Nur beim Anlegen wählbar.
  const calendars = useMemo(() => editableCalendars(allGroups, currentUserId), [allGroups, currentUserId]);
  const [calendarOf, setCalendarOf] = useState<string | null>(null);
  // Wer ist dabei (nur gemeinsame Kalender); leer heißt: betrifft alle in der Gruppe
  const [people, setPeople] = useState<string[]>([]);
  const [failReason, setFailReason] = useState<string | null>(null);
  const groupOf = allGroups.find((g) => g.id === calendarOf);
  const [perWeek, setPerWeek] = useState(3);
  // Lieblingstag, freiwillig (Daria, 2026-11-16)
  const [preferredDay, setPreferredDay] = useState<number | undefined>();
  const [days, setDays] = useState<number[]>([]);
  // Geschätzte Dauer und passende Tageszeit (Blatt I, Maria 2026-12-29). `hadPlan`: stand vorher etwas, wird auch Leeren gespeichert
  const [plan, setPlan] = useState<ReminderPlan>(NO_PLAN);
  const [hadPlan, setHadPlan] = useState(false);
  // Sehr wichtige Frist: roter Punkt im Kalender (Blatt F, Maria 2026-12-28: „einfach roten Punkt“)
  const [important, setImportant] = useState(false);
  const [hadImportant, setHadImportant] = useState(false);
  // Weitere Links und Me-Challenge mit Dauer (Blatt H)
  const [moreLinks, setMoreLinks] = useState<string[]>([]);
  const [challengeDays, setChallengeDays] = useState<number | null>(null);
  const [challengeFrom, setChallengeFrom] = useState<string | null>(null);
  const [hadChallenge, setHadChallenge] = useState(false);
  const [busy, setBusy] = useState(false);
  // Doppeltippen: Zwei Tipps vor dem nächsten Zeichnen sähen beide noch `busy` = false und legten zwei Einträge an
  const saving = useRef(false);
  const [failed, setFailed] = useState(false);
  // Live speichern beim Bearbeiten: erst, wenn die Erinnerung geladen ist
  const [loaded, setLoaded] = useState(false);
  const editing = !!(editId || groupEditId);
  const live = editing && loaded;
  // Live speichern aus einer Stelle (useLiveForm); was gespeichert wird, steht bei `saves.element` unter den Feldern
  const saves = useLiveForm(live);
  const { request: requestSave, autosave, choose } = saves;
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
  // Vorlage (aus einer Nachricht): einmal beim Öffnen übernehmen
  useEffect(() => {
    if (!prefill) return;
    setWant(prefill.want);
    setDescription(prefill.description ?? '');
    setExtras({ place: prefill.place ?? '', phone: '', link: prefill.link ?? '' });
    setTimeKind(kindOfTimes(prefill.atTime, prefill.untilTime));
    setFrom(prefill.atTime ?? '');
    setUntil(prefill.untilTime ?? '');
    setMode('once');
    const d = prefill.onDate;
    if (!d || d <= localDate()) setDay('today');
    else if (d === localDate(addDays(1))) setDay('tomorrow');
    else {
      const [y, m, dd] = d.split('-');
      setDay('other');
      setDate(`${dd}.${m}.${y}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Zuletzt gewählter Kalender, nur beim Anlegen und nur, solange ich dort noch eintragen darf
  useEffect(() => {
    // Ein Habit gibt es nur im eigenen Kalender: Gemeinsame Einträge kennen kein „x-mal pro Woche“
    if (editing || copyOf || habit) return;
    AsyncStorage.getItem(LAST_CALENDAR).then((id) => {
      if (id && calendars.some((g) => g.id === id)) setCalendarOf(id);
    }, () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calendars.length]);
  const chooseCalendar = (id: string | null) => {
    setCalendarOf(id);
    setPeople([]);
    // Gemeinsame Einträge kennen kein „x-mal pro Woche“ und keine Stapel
    if (id && mode === 'week') setMode('once');
    if (id) setPick(noStack);
    AsyncStorage.setItem(LAST_CALENDAR, id ?? '').catch(() => {});
  };
  useEffect(() => {
    if (!groupEditId) return;
    let alive = true;
    loadGroupEntries().then((list) => {
      const e = list?.find((x) => x.id === groupEditId);
      if (alive && !e) setMissing(true);
      if (!alive || !e) return;
      setCalendarOf(e.groupId);
      setPeople(e.people.map((p) => p.userId));
      setWant(e.want);
      setDescription(e.description ?? '');
      setExtras({ place: e.place ?? '', phone: e.phone ?? '', link: e.link ?? '' });
      setTimeKind(kindOfTimes(e.atTime, e.untilTime));
      setFrom(e.atTime ?? '');
      setUntil(e.untilTime ?? '');
      setRemind(e.remindBefore ?? null);
      if (e.weekdays?.length) {
        setMode('days');
        setDays(e.weekdays);
      } else if (!e.onDate) {
        setMode('once');
        setDay('someday');
      } else if (!e.atTime && e.untilTime === END_OF_DAY) {
        const [, m, d] = e.onDate.split('-');
        setMode('once');
        setDay('today');
        setUntil(`${d}.${m}.`);
      } else {
        setMode('once');
        if (e.onDate === localDate()) setDay('today');
        else if (e.onDate === localDate(addDays(1))) setDay('tomorrow');
        else {
          const [y, m, d] = e.onDate.split('-');
          setDay('other');
          setDate(`${d}.${m}.${y}`);
        }
      }
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [groupEditId]);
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
      setImportant(!!r.important);
      setHadImportant(!!r.important);
      setMoreLinks(r.links?.slice(1) ?? []);
      setChallengeDays(r.challengeDays ?? null);
      // Kopie beginnt neu am Tag des Anlegens
      setChallengeFrom(editId ? (r.challengeFrom ?? null) : null);
      setHadChallenge(!!r.challengeDays);
      if (r.durationMin || r.daytimes?.length) {
        setPlan({ durationMin: r.durationMin ?? null, durationMax: r.durationMax ?? null, daytimes: r.daytimes ?? [] });
        setHadPlan(true);
      }
      if (editId) setLoaded(true);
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
        : 'Dieses Datum ist ungültig. Bitte so: 2.12. oder 2.12.2026';
  const timeReady = timesReady(timeKind, from, until, mode === 'once');
  // „Erinnerung vorher?“ nur bei einer Uhrzeit (eine Frist bis zu einem Tag steht im Tagesplan um 8:00) und nur
  // mit Push an: untergeordnete Einstellungen verschwinden, wenn die übergeordnete aus ist (Maria, 2026-12-20)
  const clockUntil = timeKind === 'until' && (mode === 'once' ? !!untilParts?.time : true);
  const remindShown =
    push && !someday && mode !== 'week' && (timeKind === 'at' || timeKind === 'range' || clockUntil);
  // Tageszeit nur ohne feste Uhrzeit: Mit „um“ oder „von … bis“ steht die Zeit schon fest
  const daytimeShown = !calendarOf && (mode === 'week' || someday || timeKind === 'none' || timeKind === 'until');
  const durationShown = !calendarOf;
  // Selbst gewählte Dauer bleibt: Danach schätzt Claude nicht mehr
  const planTouched = useRef(false);
  const pickPlan = (next: ReminderPlan) => {
    planTouched.current = true;
    choose('duration', setPlan)(next);
  };
  useEffect(() => {
    if (!estimateDuration || editing || copyOf || !durationShown || planTouched.current) return;
    const title = want.trim();
    if (title.length < 3) return;
    let gone = false;
    // Erst nach einer Pause beim Tippen fragen: eine Anfrage je Titel, nicht je Buchstabe
    const timer = setTimeout(() => {
      estimateDuration(title).then(
        (minutes) => {
          if (gone || planTouched.current || minutes === null) return;
          setPlan((p) => planWithMax(p, minutes));
        },
        () => {},
      );
    }, 1200);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [want, estimateDuration, editing, copyOf, durationShown]);
  // „Sehr wichtig“ gibt es nur für Fristen („bis“), wie der rote Punkt in Blatt F
  const importantShown = !calendarOf && mode === 'once' && !someday && timeKind === 'until';
  // Unter „Von“ und „Bis“, wenn beide Uhrzeiten lesbar sind. Bei „Feste Uhrzeit“ mit geschätzter Dauer unter der Dauer,
  // das Ende ist Beginn plus Dauer, bei einer Spanne der höhere Wert (Koordinator, 2026-12-30)
  const rangeDays = mode === 'once' ? (onDate ? [((new Date(`${onDate}T12:00:00`).getDay() + 6) % 7) + 1] : []) : days;
  const planMax = maxOf(plan);
  const belowEnd =
    timeKind === 'range' && TIME.test(until.trim()) ? until.trim() : timeKind === 'at' && planMax && durationShown && TIME.test(from.trim()) ? endAfter(from.trim(), planMax) : undefined;
  const belowTimesShown =
    belowTimes && belowEnd && TIME.test(from.trim()) && rangeDays.length
      ? belowTimes({ want: want.trim(), from: from.trim(), until: belowEnd, days: rangeDays })
      : null;
  const belowRange = timeKind === 'range' ? belowTimesShown : null;
  const belowDuration = timeKind === 'at' ? belowTimesShown : null;
  // Fahrzeit (Blatt G): nur an eigenen Terminen mit Uhrzeit, nur für die Person selbst
  const travelShown = withTravel && !calendarOf && mode === 'once' && !someday && (timeKind === 'at' || timeKind === 'range');
  // Beginn für die Schätzung: Der Weg zählt vom Termin davor oder vom Ort zu dieser Zeit, sonst von Zuhause
  // (Deine Orte, Maria Arkadieff, 2026-12-30). Ohne Tag und Uhrzeit rechnet die Schätzung von Zuhause.
  const startsAt = travelShown && onDate && TIME.test(from.trim()) ? atLocal(onDate, from.trim()) : undefined;
  const before = useEntryBefore(startsAt, { id: editId, place: extras.place });
  const travel = useTravel({ id: editId, place: extras.place, live, startsAt, before });
  const ready =
    want.trim().length > 0 &&
    (!!calendarOf || pickReady(pick)) &&
    (someday || (mode === 'once' ? !!onDate && timeReady : mode === 'week' || (days.length > 0 && timeReady)));

  const save = async () => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setFailed(false);
    const ok = await write().finally(() => {
      saving.current = false;
    });
    setBusy(false);
    if (ok) onSaved(mode === 'once' && !someday ? onDate ?? undefined : undefined);
    else setFailed(true);
  };

  /** Schreibt den Stand des Formulars; `false`, wenn es nicht geklappt hat */
  const write = async (): Promise<boolean> => {
    setFailReason(null);
    if (calendarOf) return writeGroup(calendarOf);
    // Stapel nur bei einmaligen; ein neuer entsteht erst beim Speichern. Ohne Stapel-Tabelle bleibt die Spalte unberührt.
    const stackId = stacks && mode === 'once' ? await stackIdOf(pick) : stacks ? null : undefined;
    if (stackId === false) return false;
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
      // Ohne Angabe bleiben die Spalten unberührt: So speichert das Formular auch vor der Migration 20261229000600
      // Nur bei einer Frist; ohne Frist wird ein vorher gesetzter Schalter zurückgenommen. War er nie an und ist er aus,
      // bleibt die Spalte unberührt (so speichert das Formular auch vor der Migration 20261229000700)
      ...(important || hadImportant ? { important: importantShown && important } : {}),
      // Dauer nur bei Habits; gesetzt oder vorher gesetzt, sonst bleiben die Spalten unberührt
      ...(challengeDays || hadChallenge ? { challenge: mode !== 'once' && challengeDays ? { days: challengeDays, from: challengeFrom ?? localDate() } : null } : {}),
      links: [extras.link, ...moreLinks],
      ...(hadPlan || plan.durationMin !== null || plan.daytimes.length ? { plan: { ...plan, daytimes: daytimeShown ? plan.daytimes : [] } } : {}),
    };
    if (editId) return !!(await replaceReminder(editId, input));
    const newId = await createReminder(input);
    // Fahrzeit nach dem Termin; scheitert sie, ist der Termin trotzdem gespeichert, und die App sagt es (Maria, 30.12.2026)
    if (newId && travelShown && travel.value) reported(await travel.save(newId).catch(() => false));
    return !!newId;
  };

  /** Gemeinsamer Kalender: dieselben Felder ohne „x-mal pro Woche“, Pflicht und Stapel, dazu „Wer ist dabei“ */
  const writeGroup = async (groupId: string): Promise<boolean> => {
    const times =
      someday ? {} : untilParts ? { atTime: undefined, untilTime: (untilParts.time ?? END_OF_DAY).padStart(5, '0') } : timesOf(timeKind, from, until);
    try {
      await saveGroupEntry(
        groupEditId ?? null,
        groupId,
        {
          want: want.trim().replace(/^ich will\s+/i, ''),
          description,
          ...extras,
          onDate: mode === 'once' && !someday ? (onDate ?? undefined) : undefined,
          weekdays: mode === 'days' ? days : undefined,
          ...times,
          // Ohne Mitteilungen (Kalender) ist die Wahl unsichtbar: den geladenen Vorlauf behalten, nicht löschen
          remindBefore: remindShown ? remind : push ? null : remind,
        },
        people,
      );
      return true;
    } catch (error) {
      setFailReason(errorText(error));
      return false;
    }
  };

  // Woran Live-Speichern einen neuen Stand erkennt: Ist er unverändert, schreibt es nichts
  const snapshot = JSON.stringify([want.trim(), description, extras, mode, day, date, timeKind, from, until, required, remind, perWeek, preferredDay, days, pick, people, plan, important, moreLinks, challengeDays]);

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
    requestSave('days');
  };
  // „Feste Uhrzeit“ (Blatt I): Ist noch keine Uhrzeit eingetragen, schlägt der Kalender eine vor. Nur einmalig mit Tag:
  // An festen Tagen ist jeder Tag anders belegt.
  const chooseTimeKind = (k: TimeKind) => {
    if (k === 'at' && !from.trim() && suggestTime && onDate) {
      const s = suggestTime({ day: onDate, id: editId, minutes: plan.durationMax ?? plan.durationMin ?? undefined, daytimes: plan.daytimes });
      if (s) {
        setFrom(s.time);
        setSuggested(s);
        requestSave('from');
      }
    }
    choose('time', setTimeKind)(k);
  };
  const chooseMode = choose('mode', setMode);
  const chooseDay = choose('day', setDay);
  // Stapel: Ein neuer Name speichert erst beim Verlassen seines Felds (StackChoice), eine Wahl sofort
  const pickStack = (p: StackPick) => {
    setPick(p);
    if (!p.creating) requestSave('stack');
  };

  const togglePerson = (id: string) => {
    setPeople((all) => (all.includes(id) ? all.filter((x) => x !== id) : [...all, id]));
    requestSave('people');
  };
  const nameOf = (id: string) => (id === currentUserId ? t('Du') : (users.find((u) => u.id === id)?.name ?? ''));

  const fields = (
    <>
      {/* Kalender (Maria, 2026-12-28, Mockup „Neuer Termin“): nur beim Anlegen und nur mit einem gemeinsamen Kalender,
          in dem ich eintragen darf */}
      {!editing && !copyOf && calendars.length ? (
        <FieldGroup label="Kalender">
          <ChipGroup>
            <Chip label="Mein Kalender" selected={!calendarOf} onPress={() => chooseCalendar(null)} />
            {calendars.map((g) => (
              <Chip key={g.id} noTranslate label={g.name} selected={calendarOf === g.id} onPress={() => chooseCalendar(g.id)} />
            ))}
          </ChipGroup>
        </FieldGroup>
      ) : null}
      <TextBlock
        left={(field) => (
          <>
            <TextField label="Ich will …" placeholder="joggen gehen" value={want} onChangeText={setWant} maxLength={60} required autoFocus={autoFocus && !editId} nudge={wantField} {...field} {...autosave('want', field)} />
            <ReminderExtrasFields
              value={extras}
              onChange={setExtras}
              field={field}
              live={live ? (key) => autosave(key, field) : undefined}
              onPlacePick={() => requestSave('place')}
              moreLinks={moreLinks}
              onMoreLinks={calendarOf ? undefined : setMoreLinks}
              liveMore={live ? () => autosave('links', field) : undefined}
            />
          </>
        )}
        right={(field) => <TextField label="Beschreibung" value={description} onChangeText={setDescription} maxLength={500} multiline fill {...field} {...autosave('description', field)} />}
      />
      {/* Erklärungen als Dialog mit Blasen statt als Hilfetext (Daria, 2026-11-10) */}
      <QuestionHint
        question="Wofür ist die Beschreibung?"
        answer="Postest Du nach dem Erledigen eine Me-Challenge, steht die Beschreibung dort als Vorher-Text. Das Feld ist freiwillig."
      />
      <FieldGroup label="Wie oft?" saveState={saves.mark('mode')}>
        <ChipGroup>
          <Chip label="Einmal" selected={mode === 'once'} onPress={() => chooseMode('once')} />
          {/* Ein Vorhaben „x-mal pro Woche“ bleibt persönlich (offene Frage „Habits“ im Plan) */}
          {calendarOf ? null : <Chip label="x-mal pro Woche" selected={mode === 'week'} onPress={() => chooseMode('week')} />}
          <Chip label="An festen Tagen" selected={mode === 'days'} onPress={() => chooseMode('days')} />
        </ChipGroup>
      </FieldGroup>
      {mode === 'once' ? (
        <>
          <FieldGroup label="Wann?" saveState={saves.mark('day')}>
            <ChipGroup>
              <Chip label="Heute" selected={day === 'today'} onPress={() => chooseDay('today')} />
              <Chip label="Morgen" selected={day === 'tomorrow'} onPress={() => chooseDay('tomorrow')} />
              {/* „Oder an einem bestimmten Datum“ (Daria, 2026-11-10) */}
              <Chip label="Datum" selected={day === 'other'} onPress={() => chooseDay('other')} />
              {/* Ohne Datum (Daria, 2026-11-30), nur mit Stapel-Tabelle: Davor kannte die Datenbank das nicht */}
              {stacks || calendarOf ? <Chip label="Irgendwann" selected={day === 'someday'} onPress={() => chooseDay('someday')} /> : null}
            </ChipGroup>
          </FieldGroup>
          {day === 'other' ? (
            <TextField
              label="Datum"
              placeholder="z. B. 2.12. oder 2.12.2026"
              value={date}
              onChangeText={setDate}
              onFocus={() => setDateFocused(true)}
              onBlur={() => {
                setDateFocused(false);
                requestSave('date');
              }}
              saveState={live ? saves.mark('date') : undefined}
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
              {suggestTime ? (
                <FieldGroup label="Uhrzeit" saveState={saves.mark('time')}>
                  <TimeChoice
                    kind={timeKind}
                    onKind={chooseTimeKind}
                    from={from}
                    onFrom={setFrom}
                    until={until}
                    onUntil={setUntil}
                    fromNudge={fromField}
                    untilNudge={untilField}
                    withDate
                    fromLive={live ? autosave('from') : undefined}
                    untilLive={live ? autosave('until') : undefined}
                    dayWording
                    fromHint={suggested && suggested.time === from ? (suggested.habit ? t('Vorgeschlagen: Um diese Zeit hakst Du sie meist ab.') : t('Vorgeschlagen: Da hast Du frei.')) : undefined}
                  />
                </FieldGroup>
              ) : (
                <TimeChoice
                  kind={timeKind}
                  onKind={choose('time', setTimeKind)}
                  from={from}
                  onFrom={setFrom}
                  until={until}
                  onUntil={setUntil}
                  fromNudge={fromField}
                  untilNudge={untilField}
                  withDate
                  fromLive={live ? autosave('from') : undefined}
                  untilLive={live ? autosave('until') : undefined}
                />
              )}
              {mode === 'once' ? belowRange : null}
              {travelShown ? (
                <TravelFields travel={travel} id={live ? editId : undefined} hasPlace={!!extras.place.trim()} track={(key, work) => void saves.track(key, work)} mark={saves.mark} />
              ) : null}
              {remindShown ? <RemindChoice kind={timeKind} value={remind} onChange={choose('remind', setRemind)} saveState={saves.mark('remind')} /> : null}
              {importantShown ? <SwitchRow label="Sehr wichtig" description="Im Kalender mit rotem Punkt" value={important} onValueChange={choose('important', setImportant)} /> : null}
              {daytimeShown ? <DaytimeField plan={plan} onChange={choose('daytime', setPlan)} saveState={saves.mark('daytime')} /> : null}
              {durationShown ? <DurationField plan={plan} onChange={pickPlan} saveState={saves.mark('duration')} /> : null}
              {belowDuration}
              {calendarOf ? null : (
                <FieldGroup label="Wie verbindlich?" saveState={saves.mark('required')}>
                  <ChipGroup>
                    <Chip label="Pflicht" selected={required} onPress={() => choose('required', setRequired)(true)} />
                    <Chip label="Optional" selected={!required} onPress={() => choose('required', setRequired)(false)} />
                  </ChipGroup>
                </FieldGroup>
              )}
            </>
          )}
          {someday && durationShown ? (
            <>
              <DaytimeField plan={plan} onChange={choose('daytime', setPlan)} saveState={saves.mark('daytime')} />
              <DurationField plan={plan} onChange={pickPlan} saveState={saves.mark('duration')} />
            </>
          ) : null}
          {/* Stapel (Daria, 2026-11-30): nur einmalige, freiwillig */}
          {stacks && !calendarOf ? (
            <FieldGroup label="Stapel (optional)" saveState={saves.mark('stack')}>
              <StackChoice stacks={stacks} value={pick} onChange={pickStack} nameLive={live ? autosave('stack') : undefined} />
            </FieldGroup>
          ) : null}
        </>
      ) : mode === 'week' ? (
        <>
          <FieldGroup label="Mal pro Woche" saveState={saves.mark('perWeek')}>
            <ChipGroup>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <Chip key={n} label={`${n}×`} selected={perWeek === n} onPress={() => choose('perWeek', setPerWeek)(n)} />
              ))}
            </ChipGroup>
          </FieldGroup>
          {/* Bis zum Lieblingstag steht die Aufgabe hinten; nochmal tippen nimmt ihn weg (Daria, 2026-11-16) */}
          <FieldGroup label="Am liebsten am (optional)" saveState={saves.mark('preferredDay')}>
            <ChipGroup>
              {WEEKDAYS.map((d, i) => (
                <Chip
                  key={d}
                  label={weekdayShort(i + 1)}
                  selected={preferredDay === i + 1}
                  onPress={() => {
                    setPreferredDay((p) => (p === i + 1 ? undefined : i + 1));
                    requestSave('preferredDay');
                  }}
                />
              ))}
            </ChipGroup>
          </FieldGroup>
          {daytimeShown ? <DaytimeField plan={plan} onChange={choose('daytime', setPlan)} saveState={saves.mark('daytime')} /> : null}
          {durationShown ? <DurationField plan={plan} onChange={pickPlan} saveState={saves.mark('duration')} /> : null}
        </>
      ) : (
        <>
          <NudgeArea nudge={daysField}>
            <FieldGroup label="An welchen Tagen?" saveState={saves.mark('days')}>
              <ChipGroup>
                {WEEKDAYS.map((d, i) => (
                  <Chip key={d} label={weekdayShort(i + 1)} selected={days.includes(i + 1)} onPress={() => toggleDay(i + 1)} />
                ))}
              </ChipGroup>
            </FieldGroup>
          </NudgeArea>
          <FieldGroup label="Uhrzeit" saveState={saves.mark('time')}>
            <TimeChoice
              kind={timeKind}
              onKind={choose('time', setTimeKind)}
              from={from}
              onFrom={setFrom}
              until={until}
              onUntil={setUntil}
              fromNudge={fromField}
              untilNudge={untilField}
              fromLive={live ? autosave('from') : undefined}
              untilLive={live ? autosave('until') : undefined}
              dayWording={!!suggestTime}
            />
          </FieldGroup>
          {belowRange}
          {remindShown ? <RemindChoice kind={timeKind} value={remind} onChange={choose('remind', setRemind)} saveState={saves.mark('remind')} /> : null}
          {daytimeShown ? <DaytimeField plan={plan} onChange={choose('daytime', setPlan)} saveState={saves.mark('daytime')} /> : null}
          {durationShown ? <DurationField plan={plan} onChange={pickPlan} saveState={saves.mark('duration')} /> : null}
          {belowDuration}
        </>
      )}
      {/* Me-Challenge (Blatt H): ein Habit mit Dauer, im Kalender steht „Tag 12 von 30“. Nochmal tippen gibt es nicht,
          „Ohne Ende“ nimmt die Dauer weg. */}
      {!calendarOf && mode !== 'once' ? (
        <FieldGroup label="Als Me-Challenge (optional)" saveState={saves.mark('challenge')}>
          <ChipGroup>
            <Chip label="Ohne Ende" selected={!challengeDays} onPress={() => choose('challenge', setChallengeDays)(null)} />
            {CHALLENGE_DAYS.map((n) => (
              <Chip key={n} label={t('{n} Tage', { n })} selected={challengeDays === n} onPress={() => choose('challenge', setChallengeDays)(n)} />
            ))}
          </ChipGroup>
        </FieldGroup>
      ) : null}
      {/* Wer ist dabei (Maria, 2026-12-28): Mitglieder zum Antippen. Wer eingetragen wird, bekommt eine Mitteilung und
          antwortet mit „Bin dabei“ oder „Kann nicht“. Ohne Auswahl betrifft der Eintrag alle. */}
      {groupOf ? (
        <FieldGroup label="Wer ist dabei? (optional)" saveState={saves.mark('people')}>
          <ChipGroup>
            {groupOf.members.map((m) => (
              <Chip key={m.userId} noTranslate label={nameOf(m.userId)} selected={people.includes(m.userId)} onPress={() => togglePerson(m.userId)} />
            ))}
          </ChipGroup>
        </FieldGroup>
      ) : null}
      {/* Eigene Notiz am Eintrag eines gemeinsamen Kalenders (Blatt G „Nur für Dich“): Die Beschreibung sehen alle in
          der Gruppe, die Notiz nur Du. Nur im Kalender und nur beim Bearbeiten, wenn es den Eintrag schon gibt. */}
      {withTravel && groupEditId && live ? <NoteField kind="group" id={groupEditId} label="Notiz (nur für Dich)" /> : null}
      {missing ? <Notice variant="warning" message="Diese Erinnerung gibt es nicht mehr." /> : null}
      {/* Wer sieht es? „FAQ muss den Code spiegeln“: Im gemeinsamen Kalender sehen es alle in der Gruppe */}
      {groupOf ? (
        <QuestionHint
          question="Wer sieht diesen Eintrag?"
          answer={t('Alle in „{name}“. Wer dort eintragen darf, kann ihn auch ändern und löschen. Ohne Auswahl bei „Wer ist dabei?“ erinnert die App alle in der Gruppe.', { name: groupOf.name })}
        />
      ) : (
        // Sichtbarkeit: vorerst nur für Dich (Annahme zu Frage 5, Daria, 2026-11-10: „lustig wie bei Duolingo“)
        <QuestionHint question="Wer sieht meine Erinnerungen?" answer="Nur Du und der Kater. Er kann schweigen. Meistens. Schreibst Du dem KI-Kater, bekommt Anthropic die Aufgaben und Termine, die er dafür braucht, und löscht sie in der Regel nach 30 Tagen." />
      )}
      {failed ? <Notice variant="warning" message={failReason ?? 'Nicht gespeichert. Das liegt bei uns, nicht an Dir.'} /> : null}
    </>
  );
  // Wie `kindOf` und `isHabit` in daten: wiederkehrend ist ein Habit, einmalig mit fester Uhrzeit ein Termin, sonst eine Aufgabe
  const entryKind = editing && !loaded ? undefined : mode !== 'once' ? 'habit' : day !== 'someday' && timeKind === 'at' ? 'termin' : 'aufgabe';
  return shell({
    copyOfWant,
    entryKind,
    fields: (
      <>
        {fields}
        {saves.element({ ready, snapshot, write, onResult: (ok, { leaving }) => {
            if (ok) onChanged?.();
            if (!leaving) setFailed(!ok);
          },
        })}
      </>
    ),
    // Bearbeiten speichert live, ohne Knopf
    save: editing ? null : <Button label="Speichern" onPress={save} busy={busy} disabled={!ready} whyDisabled={whyDisabled} />,
  });
}


type FieldHooks = { onFocus: () => void; onBlur: () => void; truncate: boolean };
const STACKED_HOOKS: FieldHooks = { onFocus: () => {}, onBlur: () => {}, truncate: false };

/**
 * Anteil der linken Spalte: halb und halb, solange nichts aktiv ist. Wer schreibt, bekommt zwei Drittel, die andere
 * Seite rückt zusammen, gespiegelt in beide Richtungen (Maria, 2026-12-30: „das Input für Beschreibung muss einfach
 * noch weiter schrumpfen, wenn die Inputs links aktiv sind“; ersetzt halb und halb bei einem Feld links).
 */
const LEFT_SHARE = { right: 0.34, none: 0.5, left: 0.66 };
const GROW_MS = 280;
/** Ab dieser Systemschrift (iOS „Extra Extra Extra Large“: 1,35) stehen die Felder untereinander */
const STACK_FONT_SCALE = 1.35;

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
  // Große Systemschrift (2026-12-30, Simulator: „Bes…“, Feld schmal und unten offen): Beschreibung unter den Feldern
  // statt daneben, jede Spalte in voller Breite
  const { fontScale } = useWindowDimensions();
  if (fontScale >= STACK_FONT_SCALE) {
    return (
      <View style={blockStyles.stack}>
        {left(STACKED_HOOKS)}
        {right(STACKED_HOOKS)}
      </View>
    );
  }
  return (
    <View style={blockStyles.row}>
      <Animated.View style={[blockStyles.col, { flexGrow: share }]}>{left(hooks('left'))}</Animated.View>
      <Animated.View style={[blockStyles.col, { flexGrow: Animated.subtract(1, share) }]}>{right(hooks('right'))}</Animated.View>
    </View>
  );
}

const blockStyles = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', gap: space[12] },
  stack: { gap: space[12] },
  // Breite nur aus dem Anteil, nie aus dem Inhalt: Lange Eingaben schieben die Spalte nicht auf
  col: { flexBasis: 0, flexShrink: 1, minWidth: 0, gap: space[12] },
}));
