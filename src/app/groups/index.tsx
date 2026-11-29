import { StyleSheet, View } from 'react-native';
import { Text } from '../../components/T';
import { useRouter } from 'expo-router';

import { Button } from '../../components/Button';
import { Explanation } from '../../components/Content';
import { GroupCard } from '../../components/GroupCard';
import { SubScreen } from '../../components/Screen';
import { MAX_GROUPS } from '../../data/groups';
import { useStore } from '../../data/store';
import { color, radius, space, stroke, text } from '../../theme/tokens';
import { explain } from '../../components/Nudge';
import { t } from '../../data/texts';
import { useGoBack } from '../../lib/goBack';

/** Route `groups` („Deine Gruppen“): Liste, Gründen, Beitreten. Erreichbar aus dem Feed-Reiter und aus dem Konto. */
export default function Groups() {
  const router = useRouter();
  const goBack = useGoBack();
  const { groups } = useStore();
  const full = groups.length >= MAX_GROUPS;
  const tooMany = () =>
    explain('Gruppen voll', t('Du bist bereits in {MAX_GROUPS} Gruppen. Verlasse eine Gruppe, um einer neuen beizutreten oder eine neue zu gründen.', { MAX_GROUPS }));

  return (
    <SubScreen
      title="Deine Gruppen"
      motif={{ icon: 'behausung', tint: color.accountCards.friendship[0] }}
      navigation="back"
      onLeadingPress={() => (goBack())}
      actions={
        <>
          <Button label="Gruppe gründen" onPress={() => router.push('/groups/new')} disabled={full} whyDisabled={tooMany} />
          <Button label="Mit Passcode beitreten" variant="ghost" onPress={() => router.push('/groups/join')} disabled={full} whyDisabled={tooMany} />
        </>
      }
    >
      {groups.length === 0 ? (
        <Explanation
          question="Wozu sind Gruppen?"
          answer="In einer Gruppe verteilt Ihr We-Challenges unter Euch, etwa im Verein, in der Hausgemeinschaft, der WG oder der Familie."
        />
      ) : null}
      {/* Zwischen zwei Gruppen mehr Luft als in einer Gruppe (Daria, 2026-11-29) */}
      <View style={styles.list}>
        {groups.map((g) => (
          <GroupCard
            key={g.id}
            group={g}
            onFeed={() => router.dismissTo({ pathname: '/feed', params: { gruppe: g.id } })}
            onManage={() => router.push(`/groups/${g.id}`)}
          />
        ))}
      </View>
      {full ? <Text style={styles.meta}>{t('Du bist in {MAX_GROUPS} Gruppen. Mehr geht nicht.', { MAX_GROUPS })}</Text> : null}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  list: { gap: space[32] },
  card: {
    borderRadius: radius.md,
    backgroundColor: color.bg.surface,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: space[12], padding: space[16] },
  links: { flexDirection: 'row', borderTopWidth: stroke.ultraThin, borderTopColor: color.line.hairline },
  link: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[8], minHeight: 52 },
  linkText: { ...text.body, color: color.text.primary },
  divider: { width: stroke.ultraThin, backgroundColor: color.line.hairline, marginVertical: space[12] },
  crystal: { width: 30, height: 24, alignItems: 'center' },
  crystalFloat: { position: 'absolute', top: (24 - 52) / 2 },
  pressed: { opacity: 0.7 },
  flex: { flex: 1, gap: space[4] },
  name: { ...text.cardTitle, color: color.text.primary },
  // Sätze stehen in der Schrift des Texts, Mono nur für Angaben wie Zeit, Ort und Zählung (Daria, 2026-11-29)
  meta: { ...text.caption, color: color.text.secondary },
  eden: { flexDirection: 'row', alignItems: 'center', gap: space[6] },
  edenValue: { ...text.metricSm, color: color.text.primary },
});
