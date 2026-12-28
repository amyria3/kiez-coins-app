import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import { Notice } from '@kiezcoins/ui/components/Content';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { BusinessCard } from '../../components/showcase/BusinessCard';
import { useAuth } from '../../data/auth';
import { cardOrigin } from '../../data/cardActions.mjs';
import { cleanCardKey } from '../../data/cardOnly.mjs';
import { loadTeamCardByKey, personShell, type CardByKey } from '../../data/teamCards';
import { StaleCardLink } from '../../components/showcase/StaleCardLink';
import { t } from '@kiezcoins/sprache/texts';
import { useWideWeb, WEB_WIDE_FROM, WEB_WIDE_MAX_WIDTH } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { themed, color, space, groundStyle } from '@kiezcoins/ui/theme/tokens';

/**
 * Route `k/[key]`: die Digitale Visitenkarte einer Person (Daria, 02.12.2026, Regel-Doc X1). kiezcoins.de/k/<schlüssel>
 * leitet hierher (api/s.mjs), QR-Code und NFC-Sticker also auch. Der Schlüssel findet die Karte, mit oder ohne
 * Schaufenster.
 * - Mit Schaufenster: weiter zur Karte im Rahmen des Schaufensters (`s/[slug]/visitenkarte` bzw. für Angemeldete
 *   `schaufenster/[id]/visitenkarte`), dort stehen Folgen und der Weg zum Schaufenster.
 * - Ohne Schaufenster: nur die Person, Knöpfe Speichern, QR-Code und Teilen (cardActions `standalone`).
 * - Karte weg: Schaufenster noch da, dann dessen Karte (V9); sonst „Diese Karte gibt es nicht mehr“ (V9a).
 * - Link abgelaufen: nur ein Hinweis. Die Karte ist ausschließlich über einen gültigen Link erreichbar (Maria,
 *   09.12.2026, Entscheidungszweig Z1).
 */
export default function KeyCard() {
  useLook();
  const { key: raw, via, von } = useLocalSearchParams<{ key: string; via?: string; von?: string }>();
  const key = cleanCardKey(raw);
  const router = useRouter();
  const { session } = useAuth();
  const [found, setFound] = useState<CardByKey | null | undefined>(undefined);
  useWideWeb();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= WEB_WIDE_FROM;

  useEffect(() => {
    loadTeamCardByKey(key).then(setFound, () => setFound(null));
  }, [key]);

  // Zurück: im Verlauf zurück, sonst Angemeldete zu „Deine Visitenkarten“, Gäste zu kiezcoins.de
  const back = () => {
    if (router.canGoBack()) return router.back();
    if (session) return router.replace('/visitenkarten');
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
  const keep = via === 'karte' ? { via } : {};
  if (found && 'moved' in found) {
    return <Redirect href={{ pathname: '/s/[slug]/visitenkarte', params: { slug: found.moved, ...keep } }} />;
  }
  // Abgelaufener Link: ein Hinweis, keine Weiterleitung, die etwas über die Karte verrät (Maria, 09.12.2026)
  if (found && 'expired' in found) return frame(<Notice message={t('Dieser Link zur Digitalen Visitenkarte gilt nicht mehr. Frag die Person nach einem neuen Link.')} />);
  if (!found || 'gone' in found) return frame(<Notice message={t('Diese Karte gibt es nicht mehr.')} />);
  if (found.showcaseSlug) {
    return <Redirect href={{ pathname: '/s/[slug]/[person]', params: { slug: found.showcaseSlug, person: found.person.slug, k: key!, ...keep } }} />;
  }
  return frame(
    <BusinessCard
      showcase={personShell(found.person)}
      viewer={session ? 'member' : 'guest'}
      origin={cardOrigin({ via, von })}
      wide={wide}
      notice={<StaleCardLink cardKey={key} temporary={found.temporary} />}
    />,
  );
}

const styles = themed(() => StyleSheet.create({
  outer: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle, alignItems: 'center' },
  inner: { flex: 1, width: '100%', maxWidth: WEB_WIDE_MAX_WIDTH },
  // Außen 40 px, dazu 16 px Innenabstand von SubScreen: wie `s/[slug]/visitenkarte`
  innerWide: { paddingHorizontal: space[40] - space[16] },
}));
