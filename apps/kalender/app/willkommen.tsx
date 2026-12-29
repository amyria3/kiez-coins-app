import { Linking, StyleSheet, View } from 'react-native';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';
import { Redirect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSession } from '@kiezcoins/daten/lib/session';
import { ActionBar } from '@kiezcoins/ui/components/ActionBar';
import { Button } from '@kiezcoins/ui/components/Button';
import { StageColumn } from '@kiezcoins/ui/components/Stage';
import { FILM_TOP, SAYING_SPACE, StartFilmFrame, useStartFilmSize } from '@kiezcoins/ui/components/StartFilmFrame';
import { Text } from '@kiezcoins/ui/components/T';
import { useDesktop, usePageGutter } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { color, groundStyle, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { KALENDER_FILM } from '../lib/startFilm';

/**
 * Nach dem Film, noch nicht angemeldet (Onboarding Blatt M, Maria Arkadieff, 2026-12-28): das letzte Bild des Films,
 * darunter „Kalender nutzen“. Kein Gastkonto, Gastkonten löscht die Datenbank nach 7 Tagen. Am Desktop steht der Knopf
 * direkt unter dem Film („Wieso so weit unten? :)“), am Handy unten wie in KiezCoins.
 */
export default function Willkommen() {
  useLook();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const { desktop } = useDesktop();
  const { loading, session } = useSession();
  const { film, width, height } = useStartFilmSize(280 + SAYING_SPACE, KALENDER_FILM);
  if (loading) return null;
  if (session) return <Redirect href="/" />;
  const legal = (doc: string) => Linking.openURL(`https://app.kiezcoins.de/legal/${doc}`);
  const start = (
    <>
      <Button label="Kalender nutzen" icon="this-way" onPress={() => router.push('/anmelden')} />
      <Text style={styles.hint}>Dein Konto bei KiezCoins gilt auch hier. Ohne Konto legt KiezCoins beim Anmelden eins an.</Text>
    </>
  );
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.top}>
        <Text style={[styles.legal, { maxWidth: width + 2 * gutter, paddingHorizontal: gutter }]}>
          Testversion ·{' '}
          <Text style={styles.link} accessibilityRole="link" onPress={() => legal('impressum')}>
            Impressum
          </Text>{' '}
          ·{' '}
          <Text style={styles.link} accessibilityRole="link" onPress={() => legal('datenschutz')}>
            Datenschutz
          </Text>{' '}
          ·{' '}
          <Text style={styles.link} accessibilityRole="link" onPress={() => legal('bedingungen')}>
            Bedingungen
          </Text>
        </Text>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingHorizontal: gutter }]}>
        <StartFilmFrame film={film} width={width} height={height} play={false} />
        {desktop ? <View style={[styles.desk, { width }]}>{start}</View> : null}
      </ScrollView>
      {desktop ? null : (
        <ActionBar>
          <StageColumn gap={space[8]}>{start}</StageColumn>
        </ActionBar>
      )}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
    top: { minHeight: FILM_TOP },
    legal: { ...text.caption, color: color.text.secondary, textAlign: 'center', alignSelf: 'center', paddingTop: space[16] },
    link: { textDecorationLine: 'underline' },
    content: { flexGrow: 1, alignItems: 'center', gap: space[40], paddingBottom: space[24] },
    desk: { gap: space[8], alignItems: 'center' },
    hint: { ...text.caption, color: color.text.secondary, textAlign: 'center' },
  }),
);
