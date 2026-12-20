import { StyleSheet, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { Button } from '../../components/Button';
import { KaterCard } from '../../components/Content';
import { PageHead, SubScreen } from '../../components/Screen';
import { useCrosspostEnabled } from '../../data/crosspost';
import { useExtrasShown, useModes } from '../../data/features';
import { useRoutineEnabled } from '../../data/routine';
import { useShowcaseEnabled } from '../../data/showcase';
import { useStore } from '../../data/store';
import { t } from '../../data/texts';
import { TOUR_OFFER_DELAY_MS, TOUR_OFFER_KEY } from '../../data/tour';
import { feedHref } from '../../lib/feedLink';
import { useGoBack } from '../../lib/goBack';
import { useLook } from '../../theme/look';
import { space, themed } from '../../theme/tokens';

type Way = { label: string; to: Href; tour?: boolean };

/**
 * Route `onboarding/start`, Schritt 3 und Abschluss (Maria Arkadieff, 2026-12-20): „Wo soll ich Dich als Erstes
 * hinbringen?“ mit Knöpfen untereinander, ein bisschen wie bei Linktree. Die Ziele folgen dem, was in Schritt 2
 * („Was möchtest Du tun?“) an ist; Profil, Einführung, erster Post und Feed gibt es immer.
 * Wer nicht „Wie geht KiezCoins?“ wählt, bekommt die Einführung wie bisher etwa 5 Minuten später angeboten (TourOffer).
 */
export default function OnboardingStart() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { profile } = useStore();
  const modes = useModes();
  const extras = useExtrasShown();
  const routine = useRoutineEnabled();
  const showcase = useShowcaseEnabled() && extras.schaufenster;
  const crosspost = useCrosspostEnabled();

  const ways: Way[] = [
    { label: t('Deckname & Profilbild anpassen'), to: '/account/profile' },
    { label: t('Wie geht KiezCoins?'), to: '/tour', tour: true },
    { label: t('Ersten Post erstellen'), to: feedHref({ erstellen: '1' }) as Href },
  ];
  if (routine) ways.push({ label: t('Erste Erinnerung anlegen'), to: '/routine/new' });
  if (modes.isVisible('groups')) ways.push({ label: t('Gruppe gründen'), to: '/groups/new' });
  if (showcase) ways.push({ label: t('Schaufenster anlegen'), to: { pathname: '/schaufenster', params: { neu: '1' } } });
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
      <PageHead title={t('Wohin zuerst?')} note={t('Schritt 3 von 3')} />
      <View style={styles.ways}>
        {ways.map((way) => (
          <Button key={way.label} label={way.label} variant="secondary" onPress={() => go(way)} />
        ))}
        <Button label="Feed erkunden" variant="ghost" onPress={() => go(null)} />
      </View>
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  ways: { gap: space[12] },
}));
