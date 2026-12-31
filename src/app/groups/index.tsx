import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@kiezcoins/ui/components/T';
import { useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { Explanation } from '@kiezcoins/ui/components/Content';
import { useDesktopContentWidth } from '@kiezcoins/ui/components/desktopColumns';
import { GroupIndex, GroupRow, GroupSortList, GroupsHead } from '../../components/GroupCard';
import { GroupInvites } from '../../components/GroupInvites';
import { CodePill } from '../../components/CodePill';
import { DesktopPill, useDesktopPillReady } from '@kiezcoins/ui/components/DesktopAside';
import { FEED_WALL_WIDTH, useDesktop } from '@kiezcoins/ui/theme/layout';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { countsTowardLimit, MAX_GROUPS } from '../../data/groups';
import { moved } from '../../data/groupOrder';
import { useMyShowcases } from '../../data/showcase';
import { useStore } from '../../data/store';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import { explain } from '@kiezcoins/ui/components/Nudge';
import { t } from '@kiezcoins/sprache/texts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { feedHref, groupFeedHref } from '../../lib/feedLink';

const TITLE = 'Deine Gruppen';

/** Route `groups` („Deine Gruppen“): Liste, Gründen, Beitreten. Erreichbar aus dem Feed-Reiter und aus dem Konto. */
export default function Groups() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const pillReady = useDesktopPillReady();
  const { groups, groupApi } = useStore();
  const showcases = useMyShowcases();
  const full = groups.filter(countsTowardLimit).length >= MAX_GROUPS;
  // Breit Index und Fokus, schmal das Register (Daria, 2026-11-30: „Den dritten finde ich am besten wo der Platz reicht
  // davor wahrscheinlich den ersten“). Breit braucht die Seite mehr als die Lesebreite.
  const { wideNav } = useDesktop();
  const indexed = wideNav && groups.length > 0;
  useDesktopContentWidth(indexed ? FEED_WALL_WIDTH : undefined);
  const [picked, setPicked] = useState(groups[0]?.id ?? '');
  // Als neuer Schritt: Zurück führt wieder hierher (Daria, 01.12.2026)
  const toFeed = (id: string) => {
    const group = groups.find((g) => g.id === id);
    if (group) router.push(groupFeedHref(group, groups));
    else router.dismissTo(feedHref({ gruppe: id }));
  };
  const toManage = (id: string) => router.push(`/groups/${id}`);
  // Reihenfolge ändern (Daria, 2026-12-01): schmal ein Modus mit kurzen Zeilen und Griffen, „Fertig“ kehrt zurück;
  // breit steht der Griff immer an den Zeilen des Index.
  // Jedes Loslassen speichert sofort; die Reihenfolge gilt nur für Dich.
  const [sorting, setSorting] = useState(false);
  const move = (from: number, to: number) => {
    if (from === to) return;
    groupApi.setOrder(moved(groups, from, to).map((g) => g.id)).catch((e: Error) => explain('Nicht gespeichert', e.message));
  };
  const motif = { icon: 'behausung' as const, tint: color.accountCards.friendship[0] };
  const tooMany = () =>
    explain('Gruppen voll', t('Du bist bereits in {MAX_GROUPS} Gruppen. Verlasse eine Gruppe, um einer neuen beizutreten oder eine neue zu gründen.', { MAX_GROUPS }));

  const actions = (
    <>
      <Button label="Neue Gruppe gründen" onPress={() => router.push('/groups/new')} disabled={full} whyDisabled={tooMany} />
      <Button label="Mit Passcode beitreten" variant="ghost" onPress={() => router.push('/groups/join')} disabled={full} whyDisabled={tooMany} />
    </>
  );

  return (
    <SubScreen
      // Breit steht der Titel im Index über dem Verzeichnis (GroupIndex), damit „— Gruppe 01“ auf seiner Linie beginnt
      title={indexed ? '' : TITLE}
      ownHead={indexed}
      motif={indexed ? undefined : motif}
      navigation="back"
      onLeadingPress={() => (goBack())}
      // „Neue Gruppe gründen“, darunter „Mit Passcode beitreten“ (Daria, 2026-12-02)
      // Breit stehen sie in der Spalte des Verzeichnisses (RegisterIndex `actions`)
      actionsStacked
      actions={indexed ? undefined : actions}
    >
      {indexed ? null : <GroupInvites />}
      {groups.length === 0 ? (
        <Explanation
          question="Wozu sind Gruppen?"
          answer="In einer Gruppe verteilt Ihr We-Challenges unter Euch, zum Beispiel im Verein, in der Hausgemeinschaft, der WG oder der Familie."
        />
      ) : null}
      {indexed ? (
        <GroupIndex
          title={TITLE}
          motif={motif}
          groups={groups}
          picked={picked}
          onPick={setPicked}
          onFeed={toFeed}
          onManage={toManage}
          onMove={move}
          actions={actions}
          // Schaufenster der Gruppe mit in den Wegen (kinWays, Daria, 02.12.2026)
          showcaseOf={(id) => {
            const s = showcases?.find((x) => x.groupId === id);
            return s ? { name: s.name, onPress: () => router.push({ pathname: '/schaufenster/[id]', params: { id: s.id } }) } : undefined;
          }}
        />
      ) : groups.length ? (
        <View style={sorting && styles.sorting}>
          <GroupsHead count={groups.length} sorting={sorting} onSort={() => setSorting(!sorting)} />
          {sorting ? (
            <GroupSortList groups={groups} onMove={move} />
          ) : (
            <View style={styles.list}>
              {groups.map((g, i) => (
                <GroupRow key={g.id} group={g} index={i} onFeed={() => toFeed(g.id)} onManage={() => toManage(g.id)} />
              ))}
            </View>
          )}
        </View>
      ) : null}
      {indexed ? <GroupInvites /> : null}
      {full ? <Text style={styles.meta}>{t('Du kannst in höchstens {MAX_GROUPS} Gruppen sein.', { MAX_GROUPS })}</Text> : null}
      {/* Passcode am Desktop als schwebendes Feld über „Etwas posten“ (Maria Arkadieff, 2026-12-23) */}
      {pillReady ? <DesktopPill><CodePill /></DesktopPill> : null}
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  // Register: Die Zeilen tragen ihre Linie oben, die letzte schließt unten ab
  list: { borderBottomWidth: 1, borderBottomColor: color.line.hairline },
  // Sortieren: Abstand unter dem Kopf wie im Index am Desktop
  sorting: { gap: space[24] },
  meta: { ...text.caption, color: color.text.secondary },
}));
