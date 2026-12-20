import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { Button } from '../../components/Button';
import { HandFrame } from '../../components/HandFrame';
import { Icon } from '../../components/icons/Icon';
import type { IconName } from '../../components/icons/svgs';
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
import { color, space, text, themed } from '../../theme/tokens';

type Way = { label: string; icon: IconName; to: Href; tour?: boolean };

/**
 * Route `onboarding/start`, Schritt 3 und Abschluss (Maria Arkadieff, 2026-12-20): „Wo soll ich Dich als Erstes
 * hinbringen?“ mit Knöpfen untereinander, ein bisschen wie bei Linktree. Die Ziele folgen dem, was in Schritt 2
 * („Was möchtest Du tun?“) an ist; Profil, Einführung und erster Post gibt es immer. Kein „Schaufenster anlegen“
 * (Maria Arkadieff, 2026-12-20: „unnötig“).
 * Jeder Knopf mit dem Icon seines Bereichs (Kamera Post, Kalender Routine, Behausung Gruppe, Flieger Weiterposten,
 * Stift Bearbeiten, Fragezeichen Einführung wie unter Dein Konto). Neben der Überschrift die Kachel „Einfach in die App“
 * mit der zeigenden Hand für „Los geht’s“ (Maria Arkadieff, 2026-12-20): direkt in den Feed, ohne Ziel.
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
    { label: t('Deckname & Profilbild anpassen'), icon: 'pencil', to: '/account/profile' },
    { label: t('Wie geht KiezCoins?'), icon: 'questionmark', to: '/tour', tour: true },
    { label: t('Ersten Post erstellen'), icon: 'camera', to: feedHref({ erstellen: '1' }) as Href },
  ];
  if (routine) ways.push({ label: t('Erste Erinnerung anlegen'), icon: 'calendar', to: '/routine/new' });
  if (modes.isVisible('groups')) ways.push({ label: t('Gruppe gründen'), icon: 'behausung', to: '/groups/new' });
  if (crosspost) ways.push({ label: t('Weiterposten einrichten'), icon: 'send', to: { pathname: '/account/features', params: { abschnitt: 'weiterposten' } } });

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
            {/* Gezeichnetes Rechteck mit Linie und Schrift der Knöpfe darunter (Maria Arkadieff, 2026-12-20) */}
            <HandFrame fill={color.bg.screen} line={color.accent.outline} />
            <Text style={styles.tileLabel}>Einfach in die App</Text>
            {/* Eigene Ebene: Im Browser läge ein blankes Svg unter dem gezeichneten Rahmen (absolut) */}
            <View>
              <Icon name="this-way" size={22} color={color.accent.outline} />
            </View>
          </Pressable>
        }
      />
      <View style={styles.ways}>
        {ways.map((way) => (
          <Button key={way.label} label={way.label} variant="secondary" icon={way.icon} onPress={() => go(way)} />
        ))}
      </View>
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  ways: { gap: space[12] },
  tile: {
    flex: 1,
    // Nicht höher als die Überschrift: wenig Polsterung, Hand dicht unter der Schrift
    paddingHorizontal: space[16],
    paddingVertical: space[4],
    justifyContent: 'center',
    alignItems: 'center',
    gap: space[4],
  },
  tileLabel: { ...text.buttonLightOnDark, color: color.accent.outline, textAlign: 'center' },
  pressed: { opacity: 0.7 },
}));
