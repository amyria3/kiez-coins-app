import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { BadgeScene, SCENE_FRAME } from '../../components/BadgeScene';
import { Button } from '@kiezcoins/ui/components/Button';
import { KaterCard } from '@kiezcoins/ui/components/Content';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { BADGES, badgeMeta, badgeTitle, useMyBadges, type BadgeKind } from '../../data/badges';
import { alertChoiceNotSaved } from '@kiezcoins/daten/lib/errors';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { themed, color, radius, space, text } from '@kiezcoins/ui/theme/tokens';
import { useLook } from '@kiezcoins/ui/theme/look';

// Darias Entwürfe (design/abzeichen/hinweis, 01.11.2026): Lots:in und Anführer:in zeigen die Karte,
// in die die Szene hineinragt; die übrigen zeigen die Szene mit der Kater-Sprechblase.
// Verlauf der Karte: oben die Farbe hinter der Szene, unten die Tiefe des Meeres.
const CARD: Partial<Record<BadgeKind, string[]>> = {
  lotse: ['#4B4A1F', '#3A4422', '#0C3236', '#0A1F4A', '#081457'],
  anfuehrer: ['#6A5418', '#4E4A22', '#17414A', '#123056', '#1A1F52'],
};

/**
 * Route `badge/[kind]`: Hinweis bei einem neuen Abzeichen (Daria, 2026-10-31). Öffnet BadgeNotice.
 * Beim Öffnen gilt das Abzeichen als gesehen. Im Kiez-Look mit Darias animierter Szene (02.11.2026).
 */
export default function NewBadgeScreen() {
  useLook();
  const goBack = useGoBack();
  const { kind: raw } = useLocalSearchParams<{ kind: string }>();
  const kind = (BADGES.some((b) => b.kind === raw) ? raw : 'pionier') as BadgeKind;
  const { mine, update } = useMyBadges();
  const own = mine?.badges.find((b) => b.badge === kind);
  const meta = badgeMeta(kind);
  const [screenWidth, setWidth] = useState(0);

  // Nur einmal versuchen: Scheitert das Speichern, lädt `update` den Stand neu (wieder ungesehen, neues Objekt),
  // und ohne diese Sperre ginge es endlos hin und her (Prüfung 12.11.2026)
  const markedSeen = useRef(false);
  useEffect(() => {
    if (!own || own.seen || markedSeen.current) return;
    markedSeen.current = true;
    update(kind, { seen: true }).catch(() => undefined);
  }, [own, kind, update]);

  const choose = async () => {
    // Klappt das Speichern nicht, bleibt die Seite offen und sagt es (Maria, 30.12.2026)
    try {
      await update(kind, { selected: true, visible: true });
    } catch (error) {
      return alertChoiceNotSaved(error);
    }
    goBack();
  };

  const badgeTitleText = badgeTitle(kind, own?.number);
  const card = CARD[kind];

  let content;
  if (card) {
    const scene = Math.round(screenWidth * 0.86);
    content = (
      <View style={[styles.card, { marginTop: Math.round(scene * 0.5) }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="karte" x1="0" y1="0" x2="0" y2="1">
              {card.map((c, i) => (
                <Stop key={c} offset={[0, 0.3, 0.55, 0.78, 1][i]} stopColor={c} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" rx={radius.xl} fill="url(#karte)" />
        </Svg>
        {screenWidth ? (
          <View style={{ marginTop: -Math.round(scene * 0.5) }}>
            <BadgeScene kind={kind} width={scene} />
          </View>
        ) : null}
        <Text style={styles.about}>Neues Abzeichen</Text>
        <Text noTranslate style={styles.cardName}>
          {badgeTitleText}
        </Text>
        <Text style={styles.cardText}>{meta.kater}</Text>
      </View>
    );
  } else {
    content = (
      <>
        <View style={[styles.scene, { backgroundColor: SCENE_FRAME[kind] }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {screenWidth ? <BadgeScene kind={kind} width={Math.round(screenWidth * 0.87)} /> : null}
        </View>
        <KaterCard>{meta.kater}</KaterCard>
      </>
    );
  }

  return (
    <SubScreen
      title="Neues Abzeichen"
      navigation="close"
      onLeadingPress={goBack}
      actions={
        <>
          {own?.selected ? null : <Button label="Am Avatar zeigen" onPress={choose} />}
          <Button label={own?.selected ? 'Weiter' : 'Später'} variant="ghost" onPress={goBack} />
        </>
      }
    >
      {content}
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  hero: { alignItems: 'center', gap: space[16], paddingTop: space[24], paddingBottom: space[8] },
  name: { ...text.display, color: color.text.primary, textAlign: 'center' },
  scene: { width: '100%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  card: {
    alignItems: 'center',
    gap: space[8],
    // Ausnahme zur Rolle `inset` (16 am Handy): Die Abzeichen-Karte hat mehr Luft, da sie wie eine Urkunde steht
    paddingHorizontal: space[24],
    paddingBottom: space[32],
    borderRadius: radius.xl,
  },
  about: { ...text.body, color: color.text.secondary, textAlign: 'center', marginTop: space[8] },
  cardName: { ...text.headline, color: color.text.primary, textAlign: 'center' },
  cardText: { ...text.reading, color: color.text.primary, textAlign: 'center', opacity: 0.85 },
}));
