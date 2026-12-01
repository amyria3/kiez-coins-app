import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import { Notice } from '../../../components/Content';
import { SubScreen } from '../../../components/Screen';
import { BusinessCard } from '../../../components/showcase/BusinessCard';
import { useAuth } from '../../../data/auth';
import { cardOrigin } from '../../../data/cardActions.mjs';
import { cleanCardKey } from '../../../data/cardOnly.mjs';
import { acceptsFriends, loadPublicShowcase, showcasePublicLink, type Showcase } from '../../../data/showcase';
import { countShowcaseVisit } from '../../../data/showcaseCard';
import { loadTeamCardByKey, withPerson } from '../../../data/teamCards';
import { useWideWeb, WEB_WIDE_FROM, WEB_WIDE_MAX_WIDTH } from '../../../theme/layout';
import { themed, color, space, groundStyle } from '../../../theme/tokens';
import { useLook } from '../../../theme/look';

/**
 * Route `s/[slug]/visitenkarte`: die Digitale Visitenkarte für alle, auch ohne Anmeldung (Daria, 2026-11-23: eine
 * Komponente für App und Web). kiezcoins.de/s/<kurzname>/visitenkarte leitet hierher (api/s.mjs), der QR-Code der
 * Karte also auch. Karte und Knöpfe sind dieselben wie in `schaufenster/[id]/visitenkarte`.
 * - Angemeldet: weiter zu `schaufenster/[id]/visitenkarte`, dort erkennt die App Team und Mitglieder.
 * - Gast: Kontakt speichern, schicken und tauschen, QR-Code, Mail, folgen über die Anmeldung.
 * - `?k=`: Schlüssel der Karte (Daria, 2026-12-01). Nur damit stehen auch die Angaben darauf, die nur auf der Karte
 *   stehen (Migration 20261201000700). Er geht bei der Weiterleitung für Angemeldete mit.
 * - `s/[slug]/[person]` ist dieselbe Seite für die Karte einer Person im Team (Daria, 2026-12-01, Migration
 *   20261201000800). Ohne gültigen Schlüssel zeigt sie nur die Karte des Schaufensters, ohne Angaben der Person.
 * - `?als=team`: Das Team öffnet die Karte aus der App im Browser ohne Anmeldung (Schaufenster › „Im Web ansehen“).
 *   Die Kennung ist kein Schutz: Wer sie von Hand anhängt, sieht nur die Knöpfe zum Weitergeben.
 */
export default function PublicBusinessCard() {
  useLook();
  const { slug, person, von, via, als, k } = useLocalSearchParams<{ slug: string; person?: string; von?: string; via?: string; als?: string; k?: string }>();
  const key = cleanCardKey(k);
  const router = useRouter();
  const { session } = useAuth();
  const [showcase, setShowcase] = useState<Showcase | null | undefined>(undefined);
  const [friendable, setFriendable] = useState(false);
  const team = als === 'team';
  // Desktop (Daria, 2026-11-28): Die Seite nutzt im Browser die volle Breite, ab 1040 px Karte links, Knöpfe rechts
  useWideWeb();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= WEB_WIDE_FROM;
  const origin = cardOrigin({ via, von });

  useEffect(() => {
    if (!slug) return;
    const load = async () => {
      // Personenkarte: Der Schlüssel entscheidet, nicht der Kurzname in der Adresse
      const card = person ? await loadTeamCardByKey(key) : null;
      const found = card && 'person' in card ? card : null;
      const s = await loadPublicShowcase(found ? found.showcaseSlug : String(slug).toLowerCase(), found ? key : person ? undefined : key);
      return s ? withPerson(s, found?.person) : s;
    };
    load().then(setShowcase, () => setShowcase(null));
  }, [slug, person, key]);
  // „Anfreunden“ kommt nach, damit die Karte nicht darauf wartet
  useEffect(() => {
    if (!showcase || session) return;
    acceptsFriends(showcase.id).then(setFriendable, () => setFriendable(false));
  }, [showcase, session]);

  // Aufruf zählt einmal pro Öffnen, das Team nicht (Angemeldete zählt die Ansicht, zu der sie weitergeleitet werden)
  const counted = useRef(false);
  useEffect(() => {
    if (!showcase || session || team || counted.current) return;
    counted.current = true;
    countShowcaseVisit(showcase.slug, 'card');
  }, [showcase, session, team]);

  // Zurück: im Verlauf zurück, sonst zum Schaufenster im Web
  const publicPage = showcase ? showcasePublicLink(showcase.slug) : 'https://kiezcoins.de';
  const openPublic = (path = '') => {
    const url = `${publicPage}${path}`;
    if (Platform.OS === 'web') window.location.assign(url);
    else Linking.openURL(url).catch(() => {});
  };
  const back = () => (router.canGoBack() ? router.back() : openPublic());

  const frame = (children: ReactNode) => (
    <View style={styles.outer}>
      <View style={[styles.inner, wide && styles.innerWide]}>
        <SubScreen title="Digitale Visitenkarte" navigation="back" onLeadingPress={back}>
          {children}
        </SubScreen>
      </View>
    </View>
  );

  if (showcase === undefined) {
    return frame(<ActivityIndicator color={color.text.secondary} />);
  }
  // Karte ausgeschaltet (Funktionen › „Digitale Visitenkarte“, Migration 20261201001000): wie ohne Schaufenster
  if (!showcase || showcase.switches.karte === false) {
    return frame(<Notice message="Zu diesem Schaufenster gibt es gerade keine Digitale Visitenkarte." />);
  }
  const s = showcase;
  if (session) {
    return (
      <Redirect
        href={{
          pathname: '/schaufenster/[id]/visitenkarte',
          params: {
            id: s.id,
            ...(via === 'karte' ? { via } : {}),
            ...(von === 'schaufenster' ? { von } : {}),
            ...(key && (!person || s.person) ? { k: key } : {}),
            ...(s.person ? { person: s.person.slug } : {}),
          },
        }}
      />
    );
  }

  const app = (param: 'folgen' | 'anfreunden') => router.push({ pathname: '/schaufenster/[id]', params: { id: s.id, [param]: '1' } });
  return frame(
    <BusinessCard
      showcase={s}
      viewer={team ? 'team' : 'guest'}
      origin={team ? 'manage' : origin}
      canBefriend={friendable}
      onFollow={() => app('folgen')}
      onBefriend={() => app('anfreunden')}
      onShowcase={() => openPublic()}
      wide={wide}
    />,
  );
}

const styles = themed(() => StyleSheet.create({
  outer: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle, alignItems: 'center' },
  inner: { flex: 1, width: '100%', maxWidth: WEB_WIDE_MAX_WIDTH },
  // Außen 40 px, dazu 16 px Innenabstand von SubScreen: Inhalt 1000 px breit wie kiezcoins.de/s/<kurzname>
  innerWide: { paddingHorizontal: space[40] - space[16] },
}));
