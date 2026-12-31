import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { Button } from '@kiezcoins/ui/components/Button';
import { HandFrame } from '@kiezcoins/ui/components/HandFrame';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import type { IconName } from '@kiezcoins/ui/components/icons/svgs';
import { KaterCard } from '@kiezcoins/ui/components/Content';
import { PageHead, SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { unbreakablePieces, useWordFit } from '@kiezcoins/ui/components/WordFit';
import { useCrosspostEnabled } from '../../data/crosspost';
import { useModes } from '../../data/features';
import { useRoutineEnabled } from '../../data/routine';
import { useStore } from '../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { TOUR_OFFER_DELAY_MS, TOUR_OFFER_KEY } from '../../data/tour';
import { feedHref } from '../../lib/feedLink';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';

type Way = { label: string; icon: IconName; to: Href; tour?: boolean };

/**
 * Route `onboarding/start`, letzter Schritt, ohne „Schritt 3 von 3“ (Maria Arkadieff, 2026-12-21: „ausblenden“) (Maria Arkadieff, 2026-12-20): „Wo soll ich Dich als Erstes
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
    { label: t('Wie funktioniert KiezCoins?'), icon: 'questionmark', to: '/tour', tour: true },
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

  // Längstes Wort der Kachel „Einfach in die App“, gemessen in ihrer Schrift (WordFit)
  const tileWords = useWordFit(unbreakablePieces(t('Einfach in die App'), false), [styles.tileLabel]);

  return (
    <SubScreen
      title=""
      navigation="back"
      onLeadingPress={goBack}
      // Kleines Kreuz: dasselbe wie „Einfach in die App“ (Maria Arkadieff, 2026-12-21)
      trailing={<IconButton icon="close" accessibilityLabel={t('Schließen')} onPress={() => go(null)} />}
      // Und unten mittig als Text mit Kreuz, dieselbe Wirkung (Maria Arkadieff, 2026-12-21)
      actions={<Button label="Schließen" variant="ghost" icon="close" onPress={() => go(null)} />}
    >
      {/* Begrüßung und Seitenkopf als ein Block ohne Abstand der Rollfläche dazwischen (statt negativem Rand am Kopf) */}
      <View>
        {/* Etwas mehr Luft bis zur Überschrift (Maria Arkadieff, 2026-12-21) */}
        <View style={styles.greeting}>
          <KaterCard>{t('Willkommen, {name}! Wo soll ich Dich als Erstes hinbringen?', { name: profile.handle || '' })}</KaterCard>
        </View>
        {tileWords.probe}
        <PageHead
          title={t('Wohin zuerst?')}
          // Die Kachel bleibt so breit wie ihr längstes Wort samt Rand, sonst steht sie unter der Überschrift
          asideMinWidth={(tileWords.widths[0] ?? 0) + space[16] * 2}
          aside={
            <Pressable accessibilityRole="button" onPress={() => go(null)} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
              {/* Gezeichnetes Rechteck mit Linie und Schrift der Knöpfe darunter (Maria Arkadieff, 2026-12-20) */}
              <HandFrame fill={color.bg.screen} line={color.accent.outline} />
              <Text style={styles.tileLabel}>Einfach in die App</Text>
              {/* Hand unten rechts (Maria Arkadieff, 2026-12-21). Eigene Ebene: Im Browser läge ein blankes Svg unter dem
                  gezeichneten Rahmen (absolut). */}
              <View style={styles.tileHand}>
                <Icon name="this-way" size={22} color={color.accent.outline} />
              </View>
            </Pressable>
          }
        />
      </View>
      <View style={styles.ways}>
        {ways.map((way) => (
          <Button
            key={way.label}
            label={way.label}
            variant="secondary"
            icon={way.icon}
            // Text und Icon in allen Knöpfen gleich breit, Icons als Spalte (Maria Arkadieff, 2026-12-21)
            aligned
            onPress={() => go(way)}
          />
        ))}
      </View>
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  ways: { gap: space[12] },
  tile: {
    flex: 1,
    // Beschriftung oben links, Hand unten rechts, wie eine Kachel; nicht höher als die Überschrift
    paddingHorizontal: space[16],
    paddingVertical: space[12],
    justifyContent: 'space-between',
  },
  tileLabel: { ...text.buttonLightOnDark, color: color.accent.outline },
  tileHand: { alignSelf: 'flex-end' },
  greeting: { marginBottom: space[16] },
  pressed: { opacity: 0.7 },
}));
