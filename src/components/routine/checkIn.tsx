import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { easyPlan, mergeCheckIn, sickPlan, type CheckInDay } from '../../data/checkIn';
import { weekdayLong } from '../../data/katerRoutine';
import {
  addDays,
  attendAppointment,
  callOffToday,
  capitalize,
  isoWeekday,
  loadCheckIn,
  loadRoutineDays,
  localDate,
  missAppointment,
  postponeReminder,
  saveCheckIn,
  skipReminderToday,
  type Mood,
  type OpenAppointment,
  type Reminder,
} from '../../data/reminders';
import { bumpRoutine, useRoutineVersion } from '../../data/routineView';
import { t } from '../../data/texts';
import { katerSoundsNow } from '../../data/features';
import { playKaterSound, REPLY_DELAY_MS } from '../../lib/katerSound';
import { CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, KaterCard } from '../Content';
import { themed } from '../../theme/tokens';
import { KaterChat } from './katerChat';
import { FACE_LOOK_LABEL, useKaterLook } from './katerLook';
import { useFaceLookAvailable } from '../../data/faceLook';

/**
 * Der Kater fragt nach (Daria, 2026-11-30: „wie kann die App Verbindlichkeit belohnen, aber unangenehmen Druck
 * vermeiden?“). Einmal am Tag, mit Antworten zum Antippen statt eines freien Chats, eine Frage nach der anderen:
 * 1. Ein Termin der letzten Woche ist vorbei und weder abgehakt noch abgesagt: „Warst Du da?“ Ein Termin gilt bis zur
 *    Antwort als offen, nie als ausgefallen. „War da“ hakt ihn an seinem Tag ab, „Verschoben“ öffnet ihn zum
 *    Umplanen, „Hat nicht geklappt“ beendet ihn, ohne dass er als ausgefallen zählt.
 * 2. „Moin! Wie geht’s?“ Die Antwort steht in der Statistik (`routine_moods`, Daria, 2026-11-30) und passt den
 *    Tag an:
 *    - „Bin krank“: Alle Aufgaben von heute ruhen (`sickPlan`), das zählt nicht als ausgefallen.
 *    - „Geht so“: Je Termin von heute fragt er „Durchziehen oder verschieben?“, danach nennt er die Vorhaben von
 *      heute und verschiebt nichts (`easyPlan`). Was nicht geht, setzt Du selbst aus.
 *    - „Bin krank“: Je Termin von heute fragt er „Ziehst Du das durch?“ mit Durchziehen oder Absagen (Daria,
 *      2026-11-30: „ob die Person Termine durchziehen oder absagen will“).
 * Danach spricht der Kater wie bisher (`line`). Er lobt, wenn Du da warst, und mahnt nie.
 */
type Attended = 'da' | 'verschoben' | 'nicht';
type Go = 'hin' | 'absagen' | 'verschieben';

/** Was heute nach dem Befinden schon beantwortet ist: Termine und das „Okay“ zu den Vorhaben */
const ANSWERED_KEY = 'routine-kater-antworten';

const MOODS: { key: Mood; label: string }[] = [
  { key: 'exzellent', label: 'Exzellent' },
  { key: 'gut', label: 'Gut' },
  { key: 'geht-so', label: 'Geht so' },
  { key: 'krank', label: 'Bin krank' },
];
const ATTENDED: { key: Attended; label: string }[] = [
  { key: 'da', label: 'War da' },
  { key: 'verschoben', label: 'Verschoben' },
  { key: 'nicht', label: 'Hat nicht geklappt' },
];
// „Durchziehen“ statt „Ich gehe hin“ (Daria, 2026-11-30)
const GO_SICK: { key: Go; label: string }[] = [
  { key: 'hin', label: 'Durchziehen' },
  { key: 'absagen', label: 'Absagen' },
];
const GO_EASY: { key: Go; label: string }[] = [
  { key: 'hin', label: 'Durchziehen' },
  { key: 'verschieben', label: 'Verschieben' },
];
const OKAY: { key: 'ok'; label: string }[] = [{ key: 'ok', label: 'Okay' }];
/** Antwort „Schau mich an“ neben den vier Befinden */
const LOOK = 'schau';

/** Offene Termine der letzten sieben Tage, der jüngste zuerst */
function useOpenAppointments(): OpenAppointment[] | undefined {
  const [open, setOpen] = useState<OpenAppointment[] | undefined>(undefined);
  const version = useRoutineVersion();
  useEffect(() => {
    const today = new Date();
    loadRoutineDays(addDays(-7, today), addDays(-1, today)).then(
      (days) => setOpen([...days.open].sort((a, b) => b.day.localeCompare(a.day) || (b.atTime ?? '').localeCompare(a.atTime ?? ''))),
      () => setOpen([]),
    );
  }, [version]);
  return open;
}

/** Antworten des Tages auf dem Gerät: Befinden als „2026-11-30 gut“, Antworten danach als `{ day, ids }` */
const MOOD_KEY = 'routine-befinden';
async function loadLocal(): Promise<CheckInDay | null> {
  try {
    const [m, a] = await Promise.all([AsyncStorage.getItem(MOOD_KEY), AsyncStorage.getItem(ANSWERED_KEY)]);
    const day = m?.slice(0, 10) ?? null;
    const answered = a ? (JSON.parse(a) as { day: string; ids: string[] }) : null;
    const today = localDate();
    return {
      day: today,
      mood: day === today ? (m!.slice(11) as Mood) : null,
      answers: answered?.day === today ? answered.ids : [],
    };
  } catch {
    return null;
  }
}
function saveLocal(d: CheckInDay) {
  if (d.mood) AsyncStorage.setItem(MOOD_KEY, `${d.day} ${d.mood}`).catch(() => {});
  AsyncStorage.setItem(ANSWERED_KEY, JSON.stringify({ day: d.day, ids: d.answers })).catch(() => {});
}

/**
 * Befinden und Antworten von heute, vom Gerät und vom Server (anderes Gerät). Lädt neu, wenn die App wieder nach vorn
 * kommt, damit eine auf dem Handy beantwortete Frage auch im offenen Browser verschwindet. Was das Gerät dem Server
 * voraushat, etwa weil das Speichern ohne Netz fehlschlug, speichert es dabei nach.
 */
function useCheckInDay(today: string): [CheckInDay | undefined, (m: Mood) => void, (id: string) => void] {
  const [state, setState] = useState<CheckInDay | undefined>(undefined);
  const current = useRef<CheckInDay | undefined>(undefined);
  const set = (next: CheckInDay) => {
    current.current = next;
    setState(next);
    saveLocal(next);
  };
  useEffect(() => {
    let live = true;
    const sync = async () => {
      const [local, server] = await Promise.all([loadLocal(), loadCheckIn(today)]);
      if (!live) return;
      const { day, push } = mergeCheckIn(local, server, today);
      // Was hier inzwischen angetippt wurde, bleibt
      const prev = current.current?.day === today ? current.current : null;
      const next = prev ? { day: today, mood: prev.mood ?? day.mood, answers: [...new Set([...day.answers, ...prev.answers])] } : day;
      set(next);
      if (push && next.mood) saveCheckIn(today, next.mood, next.answers);
    };
    sync();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && sync());
    return () => {
      live = false;
      sub.remove();
    };
  }, [today]);
  const update = (change: (d: CheckInDay) => CheckInDay) => {
    const prev = current.current?.day === today ? current.current : { day: today, mood: null, answers: [] };
    const next = change(prev);
    set(next);
    if (next.mood) saveCheckIn(today, next.mood, next.answers);
  };
  const pickMood = (m: Mood) => update((d) => ({ ...d, mood: m }));
  const answer = (id: string) => update((d) => (d.answers.includes(id) ? d : { ...d, answers: [...d.answers, id] }));
  return [state, pickMood, answer];
}

/** „am Donnerstag“ für die letzten Tage, „gestern“ für gestern */
function whenOf(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (day === localDate(addDays(-1, new Date()))) return t('gestern');
  return t('am {day}', { day: weekdayLong(isoWeekday(date)) });
}

/** „Klavier spielen und 5 min Joga“, „A, B und C“ */
function names(list: Reminder[]): string {
  // Nur bis zwei Namen; bei mehr nennt der Kater die Zahl
  const all = list.map((r) => r.want);
  return all.length < 2 ? (all[0] ?? '') : t('{first} und {last}', { first: all.slice(0, -1).join(', '), last: all[all.length - 1] });
}

export function KaterCheckIn({ line, list }: { line: string; list: Reminder[] }) {
  const router = useRouter();
  const today = localDate();
  const open = useOpenAppointments();
  const [day, pickMood, answer] = useCheckInDay(today);
  // Stimmungsknopf „Schau mich an“ als fünfte Antwort auf „Wie geht’s?“ (Maria Arkadieff, 2026-12-22)
  const faceOn = useFaceLookAvailable();
  const look = useKaterLook();
  const mood = day?.mood;
  const answered = day ? new Set(day.answers) : undefined;
  // Was der Kater nach einer Antwort sagt, bis die nächste Frage kommt oder der Tag weiterläuft
  const [said, setSaid] = useState<string | null>(null);
  // Nach ein paar Sekunden spricht der Kater wieder über den Tag
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(null), 6000);
    return () => clearTimeout(timer);
  }, [said]);
  const plain = line ? <KaterCard>{said ?? line}</KaterCard> : said ? <KaterCard>{said}</KaterCard> : null;
  if (!day || open === undefined || !answered) return plain;

  // 1. Offene Termine der letzten Woche, einer nach dem anderen
  const appointment = open.find((a) => !answered.has(`${a.id} ${a.day}`));
  if (appointment) {
    const pick = async (a: Attended) => {
      answer(`${appointment.id} ${appointment.day}`);
      if (a === 'verschoben') {
        router.push({ pathname: '/routine/bearbeiten', params: { id: appointment.id } });
        return;
      }
      // Trillern, wenn Du da warst: Wahrgenommen ist das, was der Kater feiert. Wie alle Laute der Routine hängt es am
      // Schalter „Bei Erinnerungen“ (Maria, 21.12.2026).
      if (a === 'da') {
        if (katerSoundsNow().reminders) playKaterSound('geschafft', REPLY_DELAY_MS);
        setSaid(t('Stark, dass Du da warst!'));
      } else setSaid(t('Kommt vor. Gut, dass Du es sagst.'));
      await (a === 'da' ? attendAppointment(appointment) : missAppointment(appointment));
      bumpRoutine();
    };
    return <Ask question={t('{want} {when}: Warst Du da?', { when: whenOf(appointment.day), want: capitalize(appointment.want) })} replies={ATTENDED} onPick={pick} />;
  }

  // 2. Wie geht’s?
  if (!mood) {
    const pick = async (m: Mood) => {
      pickMood(m);
      if (m === 'exzellent' && katerSoundsNow().reminders) playKaterSound('begruessung', REPLY_DELAY_MS);
      if (m === 'krank') {
        // Alles außer Terminen ruht heute; nach den Terminen fragt der Kater gleich einzeln
        const plan = sickPlan(list);
        await Promise.all([...plan.skip.map((r) => skipReminderToday(r.id)), ...plan.postpone.map(postponeReminder)]);
        setSaid(t('Gute Besserung! Deine Aufgaben ruhen heute, das zählt nicht als ausgefallen.'));
        bumpRoutine();
      } else if (m === 'exzellent') setSaid(t('Exzellent! Dann los.'));
      else if (m === 'gut') setSaid(null);
    };
    // Kurz und locker (Daria, 2026-11-30: „Dir heute“ gestrichen). Der Kater sagt nach „Schau mich an“, was er sieht;
    // das Befinden tippt die Person danach selbst, er rät es nicht.
    const lookReady = faceOn && look.step === 'bereit';
    return (
      <Ask
        question={t('Moin! Wie geht’s?')}
        replies={lookReady ? [...MOODS, { key: LOOK, label: FACE_LOOK_LABEL }] : MOODS}
        onPick={(k) => (k === LOOK ? look.start() : pick(k))}
        between={faceOn ? look.view : null}
        below={lookReady ? look.hint : null}
      />
    );
  }

  if (mood === 'geht-so' || mood === 'krank') {
    // 3. Termine von heute, einer nach dem anderen. Krank: durchziehen oder absagen. Geht so: durchziehen oder
    // verschieben, ein mittelmäßiger Tag sagt nichts ab (Daria, 2026-11-30: „,Geht so‘ ist kein Krankenhausaufenthalt“)
    const termin = sickPlan(list).termine.find((r) => !answered.has(r.id));
    if (termin) {
      const sick = mood === 'krank';
      const pick = async (g: Go) => {
        answer(termin.id);
        if (g === 'hin') {
          setSaid(t('Stark. Ich drücke Dir die Daumen.'));
          return;
        }
        if (g === 'verschieben') {
          router.push({ pathname: '/routine/bearbeiten', params: { id: termin.id } });
          return;
        }
        setSaid(t('Abgesagt. Denk daran, auch dort Bescheid zu geben.'));
        await callOffToday(termin);
        bumpRoutine();
      };
      const at = termin.atTime ? t('heute um {time}', { time: termin.atTime }) : t('heute');
      return (
        <Ask
          question={sick ? t('{want} {when}: Ziehst Du das durch?', { want: capitalize(termin.want), when: at }) : t('{want} {when}: Durchziehen oder verschieben?', { want: capitalize(termin.want), when: at })}
          replies={sick ? GO_SICK : GO_EASY}
          onPick={pick}
        />
      );
    }
    // 4. Geht so: Der Kater nennt die Vorhaben von heute und verschiebt nichts. Was nicht geht, setzt Du selbst auf der
    // Karte aus (Daria, 2026-11-30: „Vorhaben sollte der Kater nennen und wenn ich einige davon skippen will ok“)
    const vorhaben = easyPlan(list);
    if (mood === 'geht-so' && vorhaben.length && !answered.has('vorhaben')) {
      const what = vorhaben.length > 2 ? t('{n} Vorhaben', { n: vorhaben.length }) : names(vorhaben);
      return (
        <Ask
          question={t('Dann ruhig angehen. Heute stehen {what} an. Was nicht geht, setzt Du auf der Karte aus.', { what })}
          replies={OKAY}
          onPick={() => answer('vorhaben')}
        />
      );
    }
  }
  // Nach den Fragen zum Tag: dem Kater schreiben (Maria Arkadieff, 2026-12-22)
  return (
    <View>
      {plain}
      <KaterChat />
    </View>
  );
}

/**
 * Frage des Katers mit Antworten zum Antippen, rechts wie eigene Nachrichten. `between`: Verlauf zwischen Frage und
 * Antworten (Kamera und Satz des Katers bei „Schau mich an“), `below`: Erklärung unter den Antworten.
 */
function Ask<K extends string>({
  question,
  replies,
  onPick,
  between,
  below,
}: {
  question: string;
  replies: { key: K; label: string }[];
  onPick: (k: K) => void;
  between?: ReactNode;
  below?: ReactNode;
}) {
  return (
    <View>
      <KaterCard>{question}</KaterCard>
      {between}
      <View style={styles.replies}>
        {replies.map((r) => (
          <ChatReply key={r.key} label={r.label} sent={false} onPress={() => onPick(r.key)} />
        ))}
      </View>
      {below}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  // Antworten untereinander und rechtsbündig wie eigene Nachrichten im Chat: zwischen ihnen der kleine Abstand
  // derselben Seite, zur Frage der Abstand beim Wechsel
  replies: { gap: CHAT_GAP_SAME, marginTop: CHAT_GAP_CHANGE },
}));
