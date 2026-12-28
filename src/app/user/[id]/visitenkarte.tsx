import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { Notice } from '@kiezcoins/ui/components/Content';
import { FeedSign } from '../../../components/GroupCard';
import { BadgeButton } from '@kiezcoins/ui/components/ListToggle';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { PageTabBar } from '../../../components/TabBar';
import { BusinessCard } from '../../../components/showcase/BusinessCard';
import { useStore } from '../../../data/store';
import { loadMemberCards, personShell, type MemberCard } from '../../../data/teamCards';
import { t } from '@kiezcoins/sprache/texts';
import { feedHref } from '../../../lib/feedLink';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { themed, color, space } from '@kiezcoins/ui/theme/tokens';

/**
 * Route `user/[id]/visitenkarte?karte=<id>`: die Digitale Visitenkarte einer anderen Person für Mitglieder derselben
 * Gruppe, angemeldet und ohne Link (Maria, 09.12.2026: Knopf im Profil der Person). Die Datenbank gibt die Karte nur
 * an Mitglieder der Gruppe, zu der sie gehört, und dann ganz (group_member_cards, Migration 20261209000500); bei einer
 * konspirativen Gruppe oder einem konspirativen Schaufenster gar nicht.
 * Ohne Knöpfe zum Weitergeben: Die Karte ist nur über ihren Link erreichbar (Entscheidungszweig Z1), und den hat, wer
 * sie hier sieht, nicht. Der Hinweis nennt den Grund und den Weg (Wortlaut Maria, 09.12.2026). Wege: Pfeil zurück zum Profil, Pille zur Gruppe der Karte.
 */
export default function MemberCardPage() {
  useLook();
  const { id, karte } = useLocalSearchParams<{ id: string; karte?: string }>();
  const router = useRouter();
  const goBack = useGoBack();
  const { mode, groups } = useStore();
  // undefined: lädt; null: keine Karte für Dich
  const [card, setCard] = useState<MemberCard | null | undefined>(undefined);

  useEffect(() => {
    if (mode !== 'live' || !id) return setCard(null);
    let live = true;
    loadMemberCards(id).then(
      (cards) => live && setCard(cards.find((c) => c.person.id === karte) ?? cards[0] ?? null),
      () => live && setCard(null),
    );
    return () => {
      live = false;
    };
  }, [mode, id, karte]);

  const frame = (children: React.ReactNode) => (
    <SubScreen title={t('Digitale Visitenkarte')} navigation="back" onLeadingPress={goBack} tabBar={<PageTabBar />}>
      {children}
    </SubScreen>
  );

  if (card === undefined) return frame(<ActivityIndicator color={color.text.secondary} />);
  if (!card) return frame(<Notice message={t('Diese Karte gibt es nicht mehr.')} />);

  const group = groups.find((g) => g.id === card.person.groupId);
  return frame(
    <BusinessCard
      showcase={personShell(card.person)}
      viewer="member"
      origin="link"
      passOn={false}
      notice={
        <Notice
          message={t('Du siehst diese Digitale Visitenkarte, weil Du Mitglied der Gruppe {group} bist. Wenn Du den Kontakt zu {name} teilen möchtest, frag {name} nach dem Link zur Digitalen Visitenkarte.', {
            group: card.groupName,
            name: card.person.name,
          })}
        />
      }
      after={
        group ? (
          <View style={styles.ways}>
            <BadgeButton small label="Deine {name} Gruppe" name={group.name} glyph={<FeedSign iconSize={12} />} onPress={() => router.dismissTo(feedHref({ gruppe: group.id }))} />
          </View>
        ) : null
      }
    />,
  );
}

const styles = themed(() => StyleSheet.create({
  // Wie die Wege unter der eigenen Karte (visitenkarten/[id])
  ways: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[8] },
}));
