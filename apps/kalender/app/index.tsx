import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { upcomingCalendarEvents, type CalendarEvent } from '@kiezcoins/daten/data/calendar';
import { dayRows, type DayRow } from '@kiezcoins/daten/data/dayRows';
import { answerGroupEntry, loadGroupEntries, type GroupEntry } from '@kiezcoins/daten/data/groupCalendar';
import { useHiddenEvents } from '@kiezcoins/daten/data/hiddenEvents';
import { isoWeekday, loadReminders, localDate, type Reminder } from '@kiezcoins/daten/data/reminders';
import { loadSavedEvents, type SavedShowcaseEvent } from '@kiezcoins/daten/data/savedEvents';
import { errorText } from '@kiezcoins/daten/lib/errors';
import { useSession } from '@kiezcoins/daten/lib/session';
import { getLanguage, localeTag, t } from '@kiezcoins/sprache/texts';
import { weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { Button } from '@kiezcoins/ui/components/Button';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { Text } from '@kiezcoins/ui/components/T';
import { useLook } from '@kiezcoins/ui/theme/look';
import { color, size, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { DayList } from '../components/DayList';

type Data = { list: Reminder[]; events: CalendarEvent[]; saved: SavedShowcaseEvent[]; group: GroupEntry[] };

/** Tag (Blatt F): Startseite des Kalenders. Ohne Anmeldung geht es zum Anmelden, ohne Fragen vorher. */
export default function Today() {
  useLook();
  const { loading, session } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/anmelden" />;
  return <Day me={session.user.id} />;
}

function Day({ me }: { me: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const hidden = useHiddenEvents();
  const [data, setData] = useState<Data | null>(null);
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(() => {
    // Abgesagte Termine mit, wie in KiezCoins: Sie stehen durchgestrichen statt zu verschwinden
    Promise.all([
      loadReminders(),
      upcomingCalendarEvents(1, { cancelled: true }).catch(() => []),
      loadSavedEvents(me).catch(() => []),
      loadGroupEntries().catch(() => []),
    ]).then(([list, events, saved, group]) => setData({ list: list ?? [], events, saved, group: group ?? [] }));
  }, [me]);
  // Beim Öffnen und nach dem Anlegen neu laden
  useFocusEffect(load);
  // Die Linie geht mit der Uhr
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const day = localDate(now);
  const view = data ? dayRows(day, now, { list: data.list, events: data.events.filter((e) => !hidden.has(e.id)), saved: data.saved, group: data.group, me }) : null;
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const open = (row: DayRow) => router.push(row.source === 'group' ? `/neu?gruppe=${row.id}` : `/neu?id=${row.id}`);
  const join = (row: DayRow) =>
    answerGroupEntry(row.id, 'yes')
      .then(load)
      .catch((e) => Alert.alert(t('Hat nicht geklappt'), errorText(e)));

  return (
    <View style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + space[24], paddingBottom: insets.bottom + size.control + space[32] }]}>
        <View style={styles.head}>
          <View style={styles.heading}>
            <Text style={styles.title}>Heute</Text>
            <Text noTranslate style={styles.date}>
              {dateLabel(now)}
            </Text>
          </View>
          {/* Profilkreis heißt in beiden Apps „Dein Konto“ */}
          <IconButton icon="profile-circle" accessibilityLabel={t('Dein Konto')} onPress={() => router.push('/konto')} />
        </View>
        <View style={styles.list}>
          {view && view.rows.length === 0 ? <Text style={styles.empty}>Für heute ist nichts geplant.</Text> : null}
          {view ? <DayList rows={view.rows} nowAt={view.nowAt} now={clock} onOpen={open} onJoin={join} /> : null}
        </View>
      </ScrollView>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + space[16] }]}>
        <Button label="Neuer Termin" icon="plus" onPress={() => router.push('/neu')} />
      </View>
    </View>
  );
}

/** „Mo. 28.12.“; der Tag kurz wie überall in der App (`weekdayShort`) */
function dateLabel(d: Date): string {
  const short = weekdayShort(isoWeekday(d));
  const weekday = getLanguage() === 'de' ? `${short}.` : short;
  const date = new Intl.DateTimeFormat(localeTag(), { day: '2-digit', month: '2-digit' }).format(d);
  return `${weekday} ${date}`;
}

const styles = themed(() =>
  StyleSheet.create({
    page: { flex: 1 },
    content: { paddingHorizontal: space[16], width: '100%', maxWidth: 680, alignSelf: 'center' },
    head: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingBottom: space[16] },
    heading: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: space[8] },
    title: { ...text.headline, color: color.text.primary },
    date: { ...text.body, color: color.text.secondary },
    list: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line.hairline, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line.hairline },
    empty: { ...text.body, color: color.text.secondary, paddingVertical: space[16] },
    bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space[16], width: '100%', maxWidth: 680, alignSelf: 'center' },
  }),
);
