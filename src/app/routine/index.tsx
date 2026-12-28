import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NavigationBar } from '@kiezcoins/ui/components/NavigationBar';
import { RoutineContent } from '../../components/RoutineContent';
import { useRoutineEnabled } from '../../data/routine';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { themed, color, space, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { useLook } from '@kiezcoins/ui/theme/look';
import { feedHref } from '../../lib/feedLink';
import { localDate } from '@kiezcoins/daten/data/reminders';
import { setFocusCard, setRoutineDay } from '../../data/routineView';

/**
 * Route `routine`. Die Routine ist ein Reiter im Feed (Daria, 2026-11-11): Oben steht der Umschalter, keine eigene
 * Kopfzeile. Die Seite leitet deshalb in den Feed weiter, z. B. nach „Neue Erinnerung“ ohne Verlauf.
 * Nur wo der Feed keinen Reiter „Routine“ hat (Look „Fashionable“), bleibt sie eine eigene Seite.
 *
 * `?tag=JJJJ-MM-TT&karte=<Schlüssel>` öffnet einen Tag und holt eine Karte nach vorn, wie ein Tippen auf den Termin im
 * Kalender (Maria, 2026-12-28: „Beim Klick auf die Benachrichtigung landete ich in der App. Nicht beim Termin“). So
 * verlinken die Mitteilungen zu Terminen aus Kalendern (`e:<id>`) und gemerkten Schaufenster-Terminen (`s:<id>`).
 */
export default function Routine() {
  useLook();
  const goBack = useGoBack();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const inFeed = useRoutineEnabled() && true;
  const { tag, karte } = useLocalSearchParams<{ tag?: string; karte?: string }>();
  // Vor dem Weiterleiten setzen: Tag und Karte sind geteilt (routineView), der Stapel liest sie beim Erscheinen
  useEffect(() => {
    if (typeof tag === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(tag)) setRoutineDay(tag === localDate(new Date()) ? null : tag);
    if (typeof karte === 'string' && karte) setFocusCard(karte);
  }, [tag, karte]);
  useEffect(() => {
    if (inFeed) router.dismissTo(feedHref({ reiter: 'routine' }));
  }, [inFeed, router]);
  if (inFeed) return <View style={styles.screen} />;
  // Theme Happy wie die Routine im Feed (Daria, 2026-11-14), gesetzt zentral über die Route (RouteSpace)
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <NavigationBar title="Routine" variant="back" onLeadingPress={goBack} />
      <RoutineContent bottomPad={insets.bottom + space[24]} floatBottom={insets.bottom + space[16]} />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
}));
