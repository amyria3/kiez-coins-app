import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, AppState, Easing, StyleSheet, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@kiezcoins/ui/components/Button';
import { KaterMessage } from '../../components/KaterMessage';
import { NavigationBar } from '@kiezcoins/ui/components/NavigationBar';
import { Notice } from '@kiezcoins/ui/components/Content';
import { AUTO_CHECK_MS, clearAutoCheck, isAutoCheckArmed } from '../../data/autoCheck';
import { katerSoundsNow } from '../../data/features';
import { capitalize, dueToday, finishStartedPost, goalOf, loadReminders, markReminderDone, setRoutinePost, type Reminder } from '@kiezcoins/daten/data/reminders';
import { playKaterSound, REPLY_DELAY_MS } from '../../lib/katerSound';
import { bumpRoutine } from '../../data/routineView';
import { t } from '@kiezcoins/sprache/texts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { themed, color, space, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { useDesktop, usePageGutter } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { feedHref } from '../../lib/feedLink';

/**
 * Alles für heute geschafft (Maria, 21.12.2026, „mehr Geräusch nutzen“): Der Kater trillert, aber nur beim letzten
 * Haken des Tages. Ein Laut bei jedem Haken würde abends beim Abhaken von zehn Dingen zum Rauschen; so bleibt das
 * Trillern selten und bedeutet etwas. Offen heißt, was auch die Erinnerung im Feed zählt (`dueToday`).
 */
async function cheerIfDayDone() {
  if (!katerSoundsNow().reminders) return;
  const list = await loadReminders().catch(() => null);
  if (list?.length && !list.some((r) => dueToday(r))) playKaterSound('geschafft', REPLY_DELAY_MS);
}

/**
 * Route `routine/[id]` (Daria, 2026-11-10): Erledigt melden.
 * Seit 2026-11-16 (Daria): „Starten (mit Post)“ postet das Vorher einer Me-Challenge mit Titel und Beschreibung,
 * ohne abzuhaken. Danach steht hier „Fertig – mit Post“: Es hakt ab, hängt die Erledigung an die Me-Challenge und
 * öffnet das Nachher. „Nur abhaken“ geht immer. Den Strich für die Woche gibt es erst mit Fertig oder Abhaken.
 * Seit 2026-11-30 (Daria): Wer ohne Post fertig ist, muss nicht noch einmal tippen. Kommt man frisch von „Erledigt“ auf
 * der Karte, läuft „Nur abhaken“ in `AUTO_CHECK_MS` voll und hakt dann von selbst ab (siehe `useAutoCheck`). Seit
 * 2026-12-01 hakt auch das Verlassen der Seite in dieser Zeit ab; „Doch nicht, ist noch offen“ lässt die Aufgabe offen.
 */
/** Gehört zu „Me & Myself“: gelb wie die Routine (Daria, 2026-11-13) */
export default function ReminderDoneScreen() {
  useLook();
  // Theme Happy kommt zentral über die Route (RouteSpace)
  return <ReminderDone />;
}

function ReminderDone() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const goBack = useGoBack();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const { desktop } = useDesktop();
  const [reminder, setReminder] = useState<Reminder | null | undefined>(undefined);
  const [busy, setBusy] = useState<'start' | 'post' | 'check' | null>(null);
  const [failed, setFailed] = useState(false);

  // Beim Öffnen: kam man gerade über „Erledigt“ auf der Karte hierher? (src/data/autoCheck.ts)
  const [armed] = useState(() => isAutoCheckArmed(id));

  useEffect(() => {
    loadReminders().then((all) => setReminder(all?.find((r) => r.id === id) ?? null), () => setReminder(null));
  }, [id]);

  // Nicht nach „Starten (mit Post)“: Wer schon ein Vorher gepostet hat, will das Nachher zeigen
  // Die Wartezeit läuft, sobald die Aufgabe geladen ist; das Verlassen hakt schon vorher ab (`leaveArmed`)
  const auto = useAutoCheck(armed && !!reminder && !reminder.startedChallengeId && !failed, () => finish(false), checkOnLeave, armed && reminder !== null && !reminder?.startedChallengeId && !failed);

  // Starten: Vorher posten, noch nicht abhaken. Das Erstellen-Blatt öffnet sich als Me-Challenge.
  const start = () => {
    if (!reminder) return;
    auto.stop();
    setBusy('start');
    setRoutinePost({ startReminderId: reminder.id, label: '', title: capitalize(reminder.want), text: reminder.description ?? '' });
    router.dismissTo(feedHref({ erstellen: '1' }));
  };

  // Ein Abhaken je Besuch: Knopf und Wartezeit können nicht beide zählen
  const sent = useRef(false);
  // Seite verlassen, während die Wartezeit läuft (Daria, 2026-12-01): nur speichern, die Seite ist schon weg. Auch
  // wenn die Aufgabe noch lädt: Abgehakt wird über die id aus der Adresse (Maria, 2026-12-30: „Spazieren“ abgehakt,
  // nie gespeichert). Klappt es nicht, sagt es eine Meldung, denn die Karte ist dann noch offen.
  function checkOnLeave() {
    if (!id || sent.current) return;
    sent.current = true;
    // Die Liste lädt beim Zurückkommen oft schneller, als gespeichert ist: danach noch einmal auf Zuruf
    void markReminderDone(id).then((doneId) => {
      bumpRoutine();
      if (doneId) return void cheerIfDayDone();
      Alert.alert(t('Hat nicht geklappt'), t('Der Haken ist nicht gespeichert, der Eintrag ist noch offen.'));
    });
  }
  // „Doch nicht, ist noch offen“ (Daria, 2026-12-01): kein Haken, zurück zur Liste
  const keepOpen = () => {
    auto.stop();
    goBack();
  };
  async function finish(post: boolean) {
    if (!reminder || sent.current) return;
    sent.current = true;
    auto.stop();
    setBusy(post ? 'post' : 'check');
    setFailed(false);
    const doneId = await markReminderDone(reminder.id);
    if (!doneId) {
      sent.current = false;
      setBusy(null);
      return setFailed(true);
    }
    void cheerIfDayDone();
    if (!post || !reminder.startedChallengeId) {
      setBusy(null);
      return router.back();
    }
    await finishStartedPost(reminder, doneId);
    setBusy(null);
    router.replace({ pathname: '/before-after/[id]', params: { id: reminder.startedChallengeId, schritt: 'nachher' } });
  }

  const goal = reminder ? goalOf(reminder) : 0;
  const after = reminder ? Math.min(reminder.doneThisWeek + 1, goal) : 0;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <NavigationBar title="Erledigt" variant="back" onLeadingPress={goBack} />
      {reminder === undefined ? (
        <View style={styles.center}>
          <ActivityIndicator color={color.text.secondary} />
        </View>
      ) : reminder === null ? (
        <View style={[styles.content, { paddingHorizontal: gutter }]}>
          <Notice variant="warning" message="Diese Erinnerung gibt es nicht mehr." />
        </View>
      ) : (
        <View style={[styles.center, desktop && styles.top, { paddingBottom: insets.bottom + space[24] }]}>
          <KaterMessage
            mood="high"
            title={t('{want}: {after} von {goal}!', { want: capitalize(reminder.want), after, goal })}
            body={
              after >= goal
                ? // Ohne „Zeigst Du es den anderen?“: Der Kater drängt nicht zum Posten (Daria, 2026-11-14)
                  t('Wochenziel geschafft. Ich bin so stolz, ich muss mich kurz putzen.')
                : t('Du wolltest {want}, und Du hast es getan.', { want: reminder.want })
            }
            // Beide Knöpfe als eine Gruppe dicht beieinander (Daria, 2026-11-14)
            action={
              <View style={styles.buttons}>
                {/* „Fertig – mit Post“ nur, wenn mit „Starten“ schon ein Vorher steht (Daria, 2026-11-16) */}
                {reminder.startedChallengeId ? (
                  <Button label="Fertig – mit Post" icon="camera" busy={busy === 'post'} disabled={!!busy} onPress={() => finish(true)} />
                ) : (
                  <Button label="Starten (mit Post)" icon="camera" busy={busy === 'start'} disabled={!!busy} onPress={start} />
                )}
                <Button label="Nur abhaken" variant="secondary" busy={busy === 'check'} disabled={!!busy} onPress={() => finish(false)} progress={auto.running ? auto.progress : undefined} />
                {/* Leise wie ein Nebenweg (Daria, 2026-12-01, „leiser Button“) */}
                {auto.running ? <Button label="Doch nicht, ist noch offen" variant="ghost" onPress={keepOpen} /> : null}
                {auto.running ? (
                  <Notice message={t('Ohne Post hakt die App die Erinnerung in {n} Sekunden ab, auch wenn Du die Seite verlässt.', { n: AUTO_CHECK_MS / 1000 })} />
                ) : null}
                {failed ? <Notice variant="warning" message="Nicht abgehakt. Das liegt bei uns, nicht an Dir." /> : null}
              </View>
            }
          />
        </View>
      )}
    </View>
  );
}

/**
 * Wartezeit bis zum Abhaken von selbst (Daria, 2026-11-30). Wer die Seite verlässt, während sie läuft, hat den Haken
 * trotzdem (Daria, 2026-12-01): Zurück, eine andere Seite, eine andere App oder die App schließen hakt sofort ab
 * (`onLeave`). Nur `stop` („Doch nicht, ist noch offen“, „Starten (mit Post)“ oder ein Knopf) beendet sie ohne Haken.
 */
function useAutoCheck(enabled: boolean, onDone: () => void, onLeave: () => void, leaveArmed = enabled) {
  const progress = useRef(new Animated.Value(0)).current;
  const [stopped, setStopped] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;
  const leave = useRef(onLeave);
  leave.current = onLeave;

  const running = enabled && !stopped;
  // Für das Verlassen zählt der Stand ohne Umweg über React: `stop` gilt sofort, auch wenn gleich danach navigiert wird
  const live = useRef(false);
  live.current = leaveArmed && !stopped;
  const stoppedNow = useRef(false);
  const leaveNow = useCallback(() => {
    if (!live.current || stoppedNow.current) return;
    stoppedNow.current = true;
    clearAutoCheck();
    leave.current();
  }, []);

  useEffect(() => {
    progress.setValue(0);
    if (!running) return;
    const anim = Animated.timing(progress, { toValue: 1, duration: AUTO_CHECK_MS, easing: Easing.linear, useNativeDriver: false });
    anim.start();
    // Der Zeitgeber entscheidet, nicht das Ende der Animation: Die läuft bei „weniger Bewegung“ oder im Hintergrund
    // nicht verlässlich zu Ende.
    const id = setTimeout(() => {
      if (stoppedNow.current) return;
      stoppedNow.current = true;
      clearAutoCheck();
      done.current();
    }, AUTO_CHECK_MS);
    return () => {
      clearTimeout(id);
      anim.stop();
    };
  }, [running, progress]);

  // Andere App oder App schließen: Das Betriebssystem meldet vorher „Hintergrund“
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'background' && leaveNow());
    return () => sub.remove();
  }, [leaveNow]);
  // Andere Seite davor oder zurück
  useFocusEffect(useCallback(() => leaveNow, [leaveNow]));
  // Verlassen verbraucht die Marke: Vor und Zurück im Browser starten keine zweite Wartezeit
  useEffect(
    () => () => {
      leaveNow();
      clearAutoCheck();
    },
    [leaveNow],
  );

  const stop = useCallback(() => {
    stoppedNow.current = true;
    clearAutoCheck();
    setStopped(true);
  }, []);
  return { running, progress, stop };
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  center: { flex: 1, justifyContent: 'center' },
  // Desktop: oben unter der Kopfzeile statt mitten im hohen Fenster (Daria, 2026-11-30: „Aufbau Flex etc“)
  top: { justifyContent: 'flex-start', paddingTop: space[48] },
  content: { paddingTop: space[16] },
  buttons: { alignSelf: 'stretch', gap: space[8] },
}));
