import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, Easing, StyleSheet, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '../../components/Button';
import { KaterMessage } from '../../components/KaterMessage';
import { NavigationBar } from '../../components/NavigationBar';
import { Notice } from '../../components/Content';
import { AUTO_CHECK_MS, clearAutoCheck, isAutoCheckArmed } from '../../data/autoCheck';
import { capitalize, finishStartedPost, goalOf, loadReminders, markReminderDone, setRoutinePost, type Reminder } from '../../data/reminders';
import { t } from '../../data/texts';
import { useGoBack } from '../../lib/goBack';
import { themed, color, space, groundStyle } from '../../theme/tokens';
import { useDesktop, usePageGutter } from '../../theme/layout';
import { useLook } from '../../theme/look';

/**
 * Route `routine/[id]` (Daria, 2026-11-10): Erledigt melden.
 * Seit 2026-11-16 (Daria): „Starten (mit Post)“ postet das Vorher einer Me-Challenge mit Titel und Beschreibung,
 * ohne abzuhaken. Danach steht hier „Fertig – mit Post“: Es hakt ab, hängt die Erledigung an die Me-Challenge und
 * öffnet das Nachher. „Nur abhaken“ geht immer. Den Strich für die Woche gibt es erst mit Fertig oder Abhaken.
 * Seit 2026-11-30 (Daria): Wer ohne Post fertig ist, muss nicht noch einmal tippen. Kommt man frisch von „Erledigt“ auf
 * der Karte, läuft „Nur abhaken“ in `AUTO_CHECK_MS` voll und hakt dann von selbst ab (siehe `useAutoCheck`).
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
  const auto = useAutoCheck(armed && !!reminder && !reminder.startedChallengeId && !failed, () => finish(false));

  // Starten: Vorher posten, noch nicht abhaken. Das Erstellen-Blatt öffnet sich als Me-Challenge.
  const start = () => {
    if (!reminder) return;
    auto.stop();
    setBusy('start');
    setRoutinePost({ startReminderId: reminder.id, label: '', title: capitalize(reminder.want), text: reminder.description ?? '' });
    router.dismissTo({ pathname: '/feed', params: { erstellen: '1' } });
  };

  // Ein Abhaken je Besuch: Knopf und Wartezeit können nicht beide zählen
  const sent = useRef(false);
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
                {auto.running ? (
                  <Notice message={t('Ohne Post wird es in {n} Sekunden abgehakt.', { n: AUTO_CHECK_MS / 1000 })} action={{ label: 'Anhalten', onPress: auto.stop }} />
                ) : null}
                {failed ? <Notice variant="warning" message="Abhaken hat nicht geklappt. Versuch es bitte noch einmal." /> : null}
              </View>
            }
          />
        </View>
      )}
    </View>
  );
}

/**
 * Wartezeit bis zum Abhaken von selbst (Daria, 2026-11-30). Sie läuft nur, solange die Seite vorn und die App offen ist:
 * Wechselt man in eine andere App, schließt sie oder geht zurück, wird nichts abgehakt. Kommt man zurück auf die Seite,
 * beginnt sie von vorn. `stop` hält sie für diesen Besuch ganz an („Anhalten“ oder ein Knopf).
 */
function useAutoCheck(enabled: boolean, onDone: () => void) {
  const progress = useRef(new Animated.Value(0)).current;
  const [stopped, setStopped] = useState(false);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [focused, setFocused] = useState(true);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const running = enabled && !stopped && active && focused;
  useEffect(() => {
    progress.setValue(0);
    if (!running) return;
    const anim = Animated.timing(progress, { toValue: 1, duration: AUTO_CHECK_MS, easing: Easing.linear, useNativeDriver: false });
    anim.start();
    // Der Zeitgeber entscheidet, nicht das Ende der Animation: Die läuft bei „weniger Bewegung“ oder im Hintergrund
    // nicht verlässlich zu Ende.
    const id = setTimeout(() => {
      clearAutoCheck();
      done.current();
    }, AUTO_CHECK_MS);
    return () => {
      clearTimeout(id);
      anim.stop();
    };
  }, [running, progress]);

  // Verlassen der Seite verbraucht die Marke: Vor und Zurück im Browser starten keine zweite Wartezeit
  useEffect(() => clearAutoCheck, []);

  const stop = useCallback(() => {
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
