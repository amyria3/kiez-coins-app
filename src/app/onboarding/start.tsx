import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { Button } from '../../components/Button';
import { KaterCard } from '../../components/Content';
import { PageHead, SubScreen } from '../../components/Screen';
import { Text } from '../../components/T';
import { useCrosspostEnabled } from '../../data/crosspost';
import { useModes } from '../../data/features';
import { useRoutineEnabled } from '../../data/routine';
import { useStore } from '../../data/store';
import { t } from '../../data/texts';
import { TOUR_OFFER_DELAY_MS, TOUR_OFFER_KEY } from '../../data/tour';
import { feedHref } from '../../lib/feedLink';
import { useGoBack } from '../../lib/goBack';
import { useLook } from '../../theme/look';
import { color, page, space, stroke, text, themed } from '../../theme/tokens';

type Way = { label: string; to: Href; tour?: boolean };

/**
 * Route `onboarding/start`, Schritt 3 und Abschluss (Maria Arkadieff, 2026-12-20): „Wo soll ich Dich als Erstes
 * hinbringen?“ mit Knöpfen untereinander, ein bisschen wie bei Linktree. Die Ziele folgen dem, was in Schritt 2
 * („Was möchtest Du tun?“) an ist; Profil, Einführung und erster Post gibt es immer. Kein „Schaufenster anlegen“
 * (Maria Arkadieff, 2026-12-20: „unnötig“).
 * Neben der Überschrift die Kachel „Einfach in die App“ (Maria Arkadieff, 2026-12-20): direkt in den Feed, ohne Ziel.
 * Wer nicht „Wie geht KiezCoins?“ wählt, bekommt die Einführung wie bisher etwa 5 Minuten später angeboten (TourOffer).
 */
export default function OnboardingStart() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { profile } = useStore();
  const modes = useModes();
  const routine = useRoutineEnabled();
  const crosspost = useCrosspostEnabled();

  const ways: Way[] = [
    { label: t('Deckname & Profilbild anpassen'), to: '/account/profile' },
    { label: t('Wie geht KiezCoins?'), to: '/tour', tour: true },
    { label: t('Ersten Post erstellen'), to: feedHref({ erstellen: '1' }) as Href },
  ];
  if (routine) ways.push({ label: t('Erste Erinnerung anlegen'), to: '/routine/new' });
  if (modes.isVisible('groups')) ways.push({ label: t('Gruppe gründen'), to: '/groups/new' });
  if (crosspost) ways.push({ label: t('Weiterposten einrichten'), to: { pathname: '/account/features', params: { abschnitt: 'weiterposten' } } });

  const go = async (way: Way | null) => {
    if (!way?.tour) {
      try {
        await AsyncStorage.setItem(TOUR_OFFER_KEY, String(Date.now() + TOUR_OFFER_DELAY_MS));
      } catch {
        // dann fragt die App nicht; die Einführung bleibt im Konto erreichbar
      }
    }
    // Der Feed liegt immer darunter, damit „Zurück“ vom Ziel in die App führt und nicht ins Onboarding
    router.dismissAll();
    router.replace(feedHref() as Href);
    if (way) router.push(way.to);
  };

  return (
    <SubScreen title="" navigation="back" onLeadingPress={goBack}>
      <KaterCard>{t('Willkommen, {name}! Wo soll ich Dich als Erstes hinbringen?', { name: profile.handle || '' })}</KaterCard>
      <PageHead
        title={t('Wohin zuerst?')}
        note={t('Schritt 3 von 3')}
        aside={
          <Pressable accessibilityRole="button" onPress={() => go(null)} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
            <Text style={styles.tileLabel}>Einfach in die App</Text>
          </Pressable>
        }
      />
      <View style={styles.ways}>
        {ways.map((way) => (
          <Button key={way.label} label={way.label} variant="secondary" onPress={() => go(way)} />
        ))}
      </View>
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  ways: { gap: space[12] },
  tile: {
    flex: 1,
    borderRadius: page.tileRadius,
    borderWidth: stroke.ultraThin,
    borderColor: color.line.hairline,
    backgroundColor: color.bg.surface,
    padding: space[16],
    justifyContent: 'center',
  },
  tileLabel: { ...text.bodyStrong, color: color.text.primary, textAlign: 'center' },
  pressed: { opacity: 0.7 },
}));
