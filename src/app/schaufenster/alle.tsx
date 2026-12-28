import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { Explanation } from '@kiezcoins/ui/components/Content';
import { GroupsHead, kinWays, RegisterIndex, RegisterRow } from '../../components/GroupCard';
import { useDesktopContentWidth } from '@kiezcoins/ui/components/desktopColumns';
import { FEED_WALL_WIDTH, useDesktop } from '@kiezcoins/ui/theme/layout';
import { BadgeButton } from '@kiezcoins/ui/components/ListToggle';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { ShowcaseLogo } from '../../components/ShowcasePlaceholder';
import { rememberOwnShowcase, useMyShowcases, VISIBILITY_LABELS, type Visibility } from '../../data/showcase';
import { useStore } from '../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { feedHref } from '../../lib/feedLink';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { themed, color } from '@kiezcoins/ui/theme/tokens';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * „Deine Schaufenster“ (Entwurf, Daria 02.12.2026: „wenn ich mehrere … Showcases pflege, sollten die Menu-Punkte auch so
 * stehen also in Plural und dasselbe UI Pattern für Ansicht und Verwaltung nutzen, wie Gruppen“): Register wie „Deine
 * Gruppen“. Name öffnet das Schaufenster, „Schaufenster verwalten“ seine Verwaltung.
 */
const TITLE = 'Deine Schaufenster';
// Mit nur einem: „Dein Schaufenster“ wie in der Seitenleiste (Daria, 02.12.2026)
const TITLE_ONE = 'Dein Schaufenster';

export default function ShowcaseList() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const list = useMyShowcases();
  // Breit Index und Fokus wie „Deine Gruppen“, schmal das Register
  const { wideNav } = useDesktop();
  const indexed = wideNav && !!list?.length;
  const title = list?.length === 1 ? TITLE_ONE : TITLE;
  useDesktopContentWidth(indexed ? FEED_WALL_WIDTH : undefined);
  const [picked, setPicked] = useState('');
  const noun = { one: '1 Schaufenster', many: '{n} Schaufenster' };
  const seen = (s: { visibility: Visibility }) => t(VISIBILITY_LABELS[s.visibility]);
  const open = (id: string) => router.push({ pathname: '/schaufenster/[id]', params: { id } });
  // Daria, 02.12.2026: Eine Gruppe hat keine Visitenkarte, nur Du als Mitglied eine Karte ZU dieser Gruppe
  const card = (id: string) => router.push({ pathname: '/schaufenster/[id]/meine-karte', params: { id } });
  const { groups } = useStore();
  const groupName = (id: string) => groups.find((g) => g.id === id)?.name;
  const toGroup = (id: string) => router.dismissTo(feedHref({ gruppe: id }));
  const manage = (id: string) => {
    rememberOwnShowcase(id);
    router.push('/schaufenster');
  };
  const create = <Button label="Neues Schaufenster anlegen" onPress={() => router.push({ pathname: '/schaufenster', params: { neu: '1' } })} />;
  return (
    <SubScreen
      title={indexed ? '' : title}
      navigation="back"
      onLeadingPress={() => goBack()}
      // Breit steht der Knopf in der Spalte des Verzeichnisses (RegisterIndex `actions`)
      actions={indexed ? undefined : create}
    >
      {list === null ? <ActivityIndicator color={color.text.secondary} /> : null}
      {list && !list.length ? (
        <Explanation question="Wozu ist ein Schaufenster?" answer="Dein Laden, Verein oder Club zeigt sich dort mit Angaben, Posts und Terminen, in der App und im Web." />
      ) : null}
      {indexed && list ? (
        <RegisterIndex
          title={title}
          head={<GroupsHead count={list.length} noun={noun} />}
          noun="Schaufenster"
          actions={create}
          items={list}
          picked={picked || list[0].id}
          onPick={setPicked}
          onOpen={open}
          facts={(at) => [
            { label: 'Kiez', value: list[at].kiez ?? '–', share: 1 },
            { label: 'Sichtbarkeit', value: seen(list[at]), share: 1.2 },
            { label: 'Rolle', value: list[at].founder ? t('Gegründet von Dir') : t('Im Team'), share: 1.4 },
          ]}
          // Jede Zeile trägt den Namen, die Gruppe des Schaufensters steht mit darin (Daria, 02.12.2026: „Deine Maria
          // Arkadieff Gruppe“, „Deine Maria Arkadieff Visitenkarte“, „Dein Maria Arkadieff Schaufenster verwalten“)
          ways={(at) => {
            const s = list[at];
            const group = groupName(s.groupId) ?? s.name;
            return kinWays({
              kind: 'showcase',
              showcase: { name: s.name, onPress: () => open(s.id) },
              group: { name: group, onPress: () => toGroup(s.groupId) },
              card: { name: s.name, onPress: () => card(s.id) },
              manage: { name: s.name, onPress: () => manage(s.id) },
            });
          }}
        />
      ) : list?.length ? (
        <View>
          <GroupsHead count={list.length} noun={noun} />
          <View style={styles.list}>
            {list.map((s, i) => (
              <RegisterRow
                key={s.id}
                index={i}
                name={s.name}
                level={seen(s)}
                meta={[s.kiez, s.founder ? t('Du hast es gegründet') : t('Du bist im Team')]
                  .filter(Boolean)
                  .join(' · ')}
                side={<ShowcaseLogo image={s.logo} size={40} />}
                openLabel={t('{name} ansehen', { name: s.name })}
                onOpen={() => open(s.id)}
                links={
                  <>
                    <BadgeButton small label="Deine Gruppe" icon="behausung" accessibilityLabel={t('Deine {name} Gruppe', { name: groupName(s.groupId) ?? s.name })} onPress={() => toGroup(s.groupId)} />
                    <BadgeButton small label="Deine Visitenkarte" icon="business-card" accessibilityLabel={t('Deine Visitenkarte zu {name}', { name: s.name })} onPress={() => card(s.id)} />
                    <BadgeButton small label="Schaufenster verwalten" icon="settings" accessibilityLabel={t('{name} verwalten', { name: s.name })} onPress={() => manage(s.id)} />
                  </>
                }
              />
            ))}
          </View>
        </View>
      ) : null}
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  // Register wie „Deine Gruppen“: Die Zeilen tragen ihre Linie oben, die letzte schließt unten ab
  list: { borderBottomWidth: 1, borderBottomColor: color.line.hairline },
}));
