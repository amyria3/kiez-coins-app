import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { Notice } from '../../components/Content';
import { SubScreen } from '../../components/Screen';
import { BusinessCard } from '../../components/showcase/BusinessCard';
import { useAuth } from '../../data/auth';
import { cardOrigin } from '../../data/cardActions.mjs';
import { loadOpenCard, personShell } from '../../data/teamCards';
import { t } from '../../data/texts';
import { useWideWeb, WEB_WIDE_FROM, WEB_WIDE_MAX_WIDTH } from '../../theme/layout';
import { useLook } from '../../theme/look';
import { themed, color, space, groundStyle } from '../../theme/tokens';

/**
 * Route `karte/[slug]`: die gefundene Visitenkarte (Daria, 02.12.2026, Regel-Doc V11, V11a). Aus der Feed-Suche und
 * über Google (kiezcoins.de/karte/<kurzname>). Ohne Schlüssel, also ohne die ausgeblendeten Angaben; wer alles sehen
 * soll, bekommt den Teilen-Link /k/<schlüssel>. Teilen und QR-Code zeigen hier auf diese öffentliche Seite.
 */
export default function OpenCard() {
  useLook();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const [found, setFound] = useState<Awaited<ReturnType<typeof loadOpenCard>> | undefined>(undefined);
  useWideWeb();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= WEB_WIDE_FROM;

  useEffect(() => {
    loadOpenCard(slug).then(setFound, () => setFound(null));
  }, [slug]);

  // Zurück wie bei k/[key]: im Verlauf, sonst Angemeldete zum Feed, Gäste zu kiezcoins.de
  const back = () => {
    if (router.canGoBack()) return router.back();
    if (session) return router.replace('/');
    if (Platform.OS === 'web') window.location.assign('https://kiezcoins.de');
    else Linking.openURL('https://kiezcoins.de').catch(() => {});
  };
  const frame = (children: ReactNode) => (
    <View style={styles.outer}>
      <View style={[styles.inner, wide && styles.innerWide]}>
        <SubScreen title="Digitale Visitenkarte" navigation="back" onLeadingPress={back}>
          {children}
        </SubScreen>
      </View>
    </View>
  );

  if (found === undefined) return frame(<ActivityIndicator color={color.text.secondary} />);
  if (!found) return frame(<Notice message={t('Diese Karte gibt es nicht mehr.')} />);
  return frame(<BusinessCard showcase={{ ...personShell(found.person), name: found.showcaseName ?? found.person.name }} viewer={session ? 'member' : 'guest'} origin={cardOrigin({})} wide={wide} />);
}

const styles = themed(() => StyleSheet.create({
  outer: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle, alignItems: 'center' },
  inner: { flex: 1, width: '100%', maxWidth: WEB_WIDE_MAX_WIDTH },
  innerWide: { paddingHorizontal: space[40] - space[16] },
}));
