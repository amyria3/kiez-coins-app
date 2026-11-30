import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { weekdayLong } from '../../data/katerRoutine';
import { addDays, capitalize, isoWeekday, loadRoutineDays, localDate } from '../../data/reminders';
import { t } from '../../data/texts';
import { playKaterSound } from '../../lib/katerSound';
import { CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, KaterCard } from '../Content';

/**
 * Der Kater fragt nach (Daria, 2026-11-30: „wie kann die App Verbindlichkeit belohnen, aber unangenehmen Druck
 * vermeiden?“). Einmal am Tag, mit Antworten zum Antippen statt eines freien Chats:
 * 1. Ein Termin der letzten Woche ist vorbei und weder abgehakt noch abgesagt: „Warst Du … bei …?“ Ein Termin gilt
 *    bis zur Antwort als offen, nie als ausgefallen.
 * 2. Sonst: „Wie geht's Dir heute?“ Die Antwort passt den Tag an. Sie bleibt auf dem Gerät: „Bin krank“ ist eine
 *    Angabe zur Gesundheit (Art. 9 DSGVO), auf dem Server landet nur ihre Wirkung, die ausgesetzten Aufgaben.
 * Danach spricht der Kater wie bisher (`line`).
 */
type Mood = 'gut' | 'geht-so' | 'krank';
type Attended = 'da' | 'verschoben' | 'nicht';

const MOOD_KEY = 'routine-befinden';

const MOODS: { key: Mood; label: string }[] = [
  { key: 'gut', label: 'Gut' },
  { key: 'geht-so', label: 'Geht so' },
  { key: 'krank', label: 'Bin krank' },
];
const ATTENDED: { key: Attended; label: string }[] = [
  { key: 'da', label: 'War da' },
  { key: 'verschoben', label: 'Verschoben' },
  { key: 'nicht', label: 'Hat nicht geklappt' },
];

/** Offener Termin der letzten sieben Tage, der jüngste zuerst */
function useOpenAppointment(): { day: string; want: string } | null | undefined {
  const [open, setOpen] = useState<{ day: string; want: string } | null | undefined>(undefined);
  useEffect(() => {
    const today = new Date();
    loadRoutineDays(addDays(-7, today), addDays(-1, today)).then(
      (days) => {
        const latest = [...days.openBy].sort(([a], [b]) => b.localeCompare(a))[0];
        setOpen(latest ? { day: latest[0], want: latest[1][0] } : null);
      },
      () => setOpen(null),
    );
  }, []);
  return open;
}

/** „am Donnerstag“ für die letzten Tage, „gestern“ für gestern */
function whenOf(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (day === localDate(addDays(-1, new Date()))) return t('gestern');
  return t('am {day}', { day: weekdayLong(isoWeekday(date)) });
}

export function KaterCheckIn({ line }: { line: string }) {
  const today = localDate();
  const [mood, setMood] = useState<Mood | null | undefined>(undefined);
  const [attended, setAttended] = useState<Attended | null>(null);
  const open = useOpenAppointment();
  useEffect(() => {
    AsyncStorage.getItem(MOOD_KEY).then(
      (v) => setMood(v?.startsWith(today) ? (v.slice(11) as Mood) : null),
      () => setMood(null),
    );
  }, [today]);
  const pickMood = (m: Mood) => {
    setMood(m);
    AsyncStorage.setItem(MOOD_KEY, `${today} ${m}`).catch(() => {});
  };
  const pickAttended = (a: Attended) => {
    setAttended(a);
    // Gurren, wenn Du da warst: Wahrgenommen ist das, was der Kater feiert
    if (a === 'da') playKaterSound('begruessung');
  };
  if (mood === undefined || open === undefined) return line ? <KaterCard>{line}</KaterCard> : null;

  if (open && !attended) {
    return (
      <Ask question={t('{want} {when}: Warst Du da?', { when: whenOf(open.day), want: capitalize(open.want) })} replies={ATTENDED} onPick={pickAttended} />
    );
  }
  if (!mood) return <Ask question={t('Moin! Wie geht’s Dir heute?')} replies={MOODS} onPick={pickMood} />;
  return line ? <KaterCard>{line}</KaterCard> : null;
}

/** Frage des Katers mit Antworten zum Antippen, rechts wie eigene Nachrichten */
function Ask<K extends string>({ question, replies, onPick }: { question: string; replies: { key: K; label: string }[]; onPick: (k: K) => void }) {
  return (
    <View>
      <KaterCard>{question}</KaterCard>
      <View style={styles.replies}>
        {replies.map((r) => (
          <ChatReply key={r.key} label={r.label} sent={false} onPress={() => onPick(r.key)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Antworten untereinander und rechtsbündig wie eigene Nachrichten im Chat: zwischen ihnen der kleine Abstand
  // derselben Seite, zur Frage der Abstand beim Wechsel
  replies: { gap: CHAT_GAP_SAME, marginTop: CHAT_GAP_CHANGE },
});
