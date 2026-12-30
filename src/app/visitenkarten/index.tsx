import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { Explanation } from '@kiezcoins/ui/components/Content';
import { GroupsHead, kinWays, RegisterIndex, RegisterRow } from '../../components/GroupCard';
import { useDesktopContentWidth } from '@kiezcoins/ui/components/desktopColumns';
import { FEED_WALL_WIDTH, useDesktop } from '@kiezcoins/ui/theme/layout';
import { BadgeButton } from '@kiezcoins/ui/components/ListToggle';
import { explain } from '@kiezcoins/ui/components/Nudge';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { ShowcaseLogo } from '../../components/ShowcasePlaceholder';
import { cardShareable, rememberOwnShowcase, useMyShowcases, type Showcase, type TeamCardPerson } from '../../data/showcase';
import { useStore } from '../../data/store';
import { countsTowardLimit, MAX_GROUPS } from '../../data/groups';
import { freeCardSlots, loadMyCards, withPerson } from '../../data/teamCards';
import { LEVEL_WORD } from '../../data/privacy';
import { t } from '@kiezcoins/sprache/texts';
import { feedHref } from '../../lib/feedLink';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { themed, color } from '@kiezcoins/ui/theme/tokens';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Eine Karte: eine eigene Personenkarte (`person`, mit dem Schaufenster ihrer Gruppe als Rahmen, wenn es eines gibt)
 * oder die eigene Karte eines Schaufensters, das Du mit pflegst (Regel-Doc O1 und S12, Daria, 02.12.2026).
 */
type Entry = { person?: TeamCardPerson; showcase?: Showcase; dependentPerson?: TeamCardPerson };
const entryId = (e: Entry) => e.person?.id ?? e.showcase?.id ?? '';
const entryName = (e: Entry) => e.person?.name ?? e.showcase?.name ?? '';
const entryOn = (e: Entry) => (e.person ? e.person.enabled : true);
/**
 * Weitergeben lässt sich eine Karte mit Schaufenster nur, solange es öffentlich und online ist (`cardShareable`). Die
 * Liste zeigt aber jede eigene Karte (Daria, 02.12.2026: „Ich hatte noch eine individuelle Visitenkarte“).
 */
const entryShared = (e: Entry) => (e.showcase ? cardShareable(withPerson(e.showcase, e.person)) : true);
const entryStatus = (e: Entry) => (!entryOn(e) ? t('Ausgeschaltet') : entryShared(e) ? '' : t('Nicht öffentlich'));

// Derselbe Name wie in der Seitenleiste (Daria, 02.12.2026: ein Name an jeder Stelle)
const TITLE = 'Deine Visitenkarten';

/**
 * „Deine Visitenkarten“ (Daria, 02.12.2026): Register wie „Deine Gruppen“. Erst die eigenen Karten (ohne Bezug oder zu
 * einer Gruppe), dann die Karten der Schaufenster, die Du mit pflegst und deren Karte eingeschaltet ist.
 */
export default function CardList() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { currentUserId, groups } = useStore();
  const showcases = useMyShowcases();
  // undefined: lädt; 'missing': nicht ladbar (kein Netz oder Fehler der Datenbank), dann entscheidet das Formular
  const [own, setOwn] = useState<TeamCardPerson[] | 'missing' | undefined>(undefined);

  const reload = useCallback(() => {
    if (!currentUserId) return;
    loadMyCards(currentUserId).then((all) => setOwn(all ?? 'missing'), () => setOwn('missing'));
  }, [currentUserId]);
  useFocusEffect(reload);

  const cards: Entry[] | null =
    own === undefined || !showcases
      ? null
      : (() => {
          const listedShowcases = showcases.filter((s) => s.switches.karte !== false);
          const dependent = (s: Showcase) => Array.isArray(own) ? own.find((p) => p.fromShowcase && p.showcaseId === s.id) : undefined;
          const dependentIds = new Set(listedShowcases.map(dependent).filter((p): p is TeamCardPerson => !!p).map((p) => p.id));
          return [
            ...(Array.isArray(own) ? own.filter((p) => !dependentIds.has(p.id)).map((p) => ({ person: p, showcase: showcases.find((s) => s.id === p.showcaseId) })) : []),
            ...listedShowcases.map((s) => ({ showcase: s, dependentPerson: dependent(s) })),
          ];
        })();
  const groupOf = (e: Entry) => groups.find((g) => g.id === (e.person ? e.person.groupId : e.showcase?.groupId));

  const { wideNav } = useDesktop();
  const indexed = wideNav && !!cards?.length;
  useDesktopContentWidth(indexed ? FEED_WALL_WIDTH : undefined);
  const [picked, setPicked] = useState('');
  const noun = { one: '1 Visitenkarte', many: '{n} Visitenkarten' };

  const open = (e: Entry) =>
    e.person
      ? router.push({ pathname: '/visitenkarten/[id]', params: { id: e.person.id } })
      : router.push({ pathname: '/schaufenster/[id]/visitenkarte', params: { id: e.showcase!.slug } });
  const openDependent = (person: TeamCardPerson) => router.push({ pathname: '/visitenkarten/[id]', params: { id: person.id } });
  // Die Karte des Schaufensters pflegt man im Schaufenster selbst (Daria, 02.12.2026)
  const manageEntry = (e: Entry) => {
    if (e.person) return router.push({ pathname: '/visitenkarten/[id]', params: { id: e.person.id, bearbeiten: '1' } });
    rememberOwnShowcase(e.showcase!.id);
    router.push('/schaufenster');
  };
  // Neue Karte (V3, K5): eine persönliche Karte ohne Bezug und eine je Gruppe, dieselbe Regel wie im Formular
  const slots = Array.isArray(own) ? freeCardSlots(own, groups, showcases) : null;
  const personal = Array.isArray(own) ? own.find((p) => !p.groupId) : undefined;
  // Zweiter Absatz nur, wenn er stimmt: Gruppen gibt es, und jede hat eine Karte (konspirative haben nie eine)
  const everyGroup = Array.isArray(own) && groups.length > 0 && groups.every((g) => own.some((p) => p.groupId === g.id));
  const canFound = groups.filter(countsTowardLimit).length < MAX_GROUPS;
  // Alles belegt: Marias Wortlaut (30.12.2026), mit dem Weg zur persönlichen Karte und zu einer neuen Gruppe
  const allTaken = () =>
    explain(
      'Deine persönliche Visitenkarte gibt es schon',
      [
        t('Wir bieten 1 persönliche Visitenkarte pro Person, Deine heißt „{name}“.', { name: personal?.name ?? '' }),
        everyGroup ? t('Auch jede Deiner Gruppen hat bereits eine Visitenkarte. Du kannst aber neue Gruppen für Vereine etc. erstellen. Mit ihnen bekommst Du neue Slots für weitere Visitenkarten, sobald sie auf „Etwas exklusiver“ stehen.') : '',
      ].filter(Boolean).join('\n\n'),
      [
        ...(personal ? [{ text: 'Zu meiner persönlichen Visitenkarte', onPress: () => router.push({ pathname: '/visitenkarten/[id]', params: { id: personal.id } }) }] : []),
        ...(everyGroup && canFound ? [{ text: 'Neue Gruppe gründen', onPress: () => router.push('/groups/new') }] : []),
        { text: 'OK', style: 'cancel' as const },
      ],
    );

  const create = cards ? (
    <Button
      label="Neue Visitenkarte anlegen"
      disabled={!!slots && !slots.length}
      whyDisabled={allTaken}
      onPress={() => router.push({ pathname: '/visitenkarten/[id]', params: { id: 'neu' } })}
    />
  ) : undefined;
  const bezug = (e: Entry) => (e.showcase ? e.showcase.name : groupOf(e)?.name ?? t('Ohne Bezug'));
  // Unterzeile je Karte (Rolle, Bezug), am Handy und im Verzeichnis am Desktop gleich (Maria, 21.12.2026)
  const entryMeta = (e: Entry) =>
    [e.person?.role, e.person ? (e.showcase ? t('bei {name}', { name: e.showcase.name }) : bezug(e)) : t('Karte des Schaufensters'), e.dependentPerson ? t('mit abhängiger Visitenkarte von {name}', { name: e.dependentPerson.name }) : '']
      .filter(Boolean)
      .join(' · ');

  return (
    <SubScreen
      title={indexed ? '' : TITLE}
      navigation="back"
      onLeadingPress={() => goBack()}
      // Breit steht der Knopf in der Spalte des Verzeichnisses (RegisterIndex `actions`)
      actions={indexed ? undefined : create}
    >
      {cards === null ? <ActivityIndicator color={color.text.secondary} /> : null}
      {cards && !cards.length ? (
        <Explanation question="Wozu ist eine Visitenkarte?" answer="Du teilst Name, Kontakt und Links mit einem Fingertipp, per QR-Code oder Link." />
      ) : null}
      {indexed && cards ? (
        <RegisterIndex
          title={TITLE}
          head={<GroupsHead count={cards.length} noun={noun} />}
          noun="Visitenkarte"
          actions={create}
          // Unterzeile wie am Handy: Zwei Karten können gleich heißen, etwa Deine und die Deines gleichnamigen Schaufensters
          items={cards.map((e) => ({ id: entryId(e), name: entryName(e), meta: entryMeta(e) }))}
          picked={cards.some((e) => entryId(e) === picked) ? picked : entryId(cards[0])}
          onPick={setPicked}
          onOpen={(id) => { const e = cards.find((x) => entryId(x) === id); if (e) open(e); }}
          facts={(at) => [
            { label: 'Rolle', value: cards[at].person?.role ?? '–', share: 1.2 },
            { label: 'Bezug', value: bezug(cards[at]), share: 1.4 },
            { label: 'Status', value: !entryOn(cards[at]) ? t('Aus') : entryShared(cards[at]) ? t('An') : t('Nicht öffentlich'), share: 1 },
          ]}
          // Name in jeder Zeile, Schaufenster und Gruppe der Karte mit darin (kinWays, Daria, 02.12.2026: „Auch hier, same“)
          ways={(at) => {
            const e = cards[at];
            const name = entryName(e);
            const g = groupOf(e);
            const sc = e.showcase;
            return kinWays({
              kind: 'card',
              showcase: sc ? { name: sc.name, onPress: () => router.push({ pathname: '/schaufenster/[id]', params: { id: sc.id } }) } : undefined,
              group: g ? { name: g.name, onPress: () => router.dismissTo(feedHref({ gruppe: g.id })) } : undefined,
              card: { name, onPress: () => open(e) },
              dependentCard: e.dependentPerson ? { name: e.dependentPerson.name, onPress: () => openDependent(e.dependentPerson!) } : undefined,
              manage: { name, onPress: () => manageEntry(e) },
            });
          }}
        />
      ) : cards?.length ? (
        <View>
          <GroupsHead count={cards.length} noun={noun} />
          <View style={styles.list}>
            {cards.map((e, i) => (
              <RegisterRow
                key={entryId(e)}
                index={i}
                name={entryName(e)}
                // Karten sind immer öffentlich (V11); erreicht sie niemand, steht dort statt der Stufe der Grund
                level={entryStatus(e) || t(LEVEL_WORD.card)}
                meta={entryMeta(e)}
                side={<ShowcaseLogo image={e.person?.photo ?? e.showcase?.logo} size={40} />}
                openLabel={t('Visitenkarte von {name} ansehen', { name: entryName(e) })}
                onOpen={() => open(e)}
                links={
                  <>
                    <BadgeButton small label="Ansehen" icon="business-card" onPress={() => open(e)} />
                    <BadgeButton small label="Visitenkarte verwalten" icon="settings" onPress={() => manageEntry(e)} />
                    {e.dependentPerson ? <BadgeButton small label="Abhängige Visitenkarte ansehen" icon="business-card" onPress={() => openDependent(e.dependentPerson!)} /> : null}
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
  list: { borderBottomWidth: 1, borderBottomColor: color.line.hairline },
}));
