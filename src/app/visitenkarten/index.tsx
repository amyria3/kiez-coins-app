import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Button } from '../../components/Button';
import { Explanation } from '../../components/Content';
import { GroupsHead, kinWays, RegisterIndex, RegisterRow } from '../../components/GroupCard';
import { useDesktopContentWidth } from '../../components/DesktopNav';
import { FEED_WALL_WIDTH, useDesktop } from '../../theme/layout';
import { BadgeButton } from '../../components/ListToggle';
import { explain } from '../../components/Nudge';
import { SubScreen } from '../../components/Screen';
import { ShowcaseLogo } from '../../components/ShowcasePlaceholder';
import { hasDigitalCard, rememberOwnShowcase, useMyShowcases, type Showcase, type TeamCardPerson } from '../../data/showcase';
import { useStore } from '../../data/store';
import { loadOwnTeamCard } from '../../data/teamCards';
import { t } from '../../data/texts';
import { feedHref } from '../../lib/feedLink';
import { useGoBack } from '../../lib/goBack';
import { themed, color } from '../../theme/tokens';
import { useLook } from '../../theme/look';

/**
 * Eine Karte: die eigene Personenkarte im Team (`person`) oder, ohne sie, die Karte des Schaufensters selbst, die die
 * Gründer:in über „Digitale Visitenkarte“ einschaltet. Die zweite fehlte hier bis 02.12.2026, die Liste war für
 * Gründer:innen leer (Daria: „Meine Visitenkarten kommen wieder oder?“).
 */
type Entry = { showcase: Showcase; person?: TeamCardPerson };
const entryId = (e: Entry) => e.person?.id ?? e.showcase.id;
const entryName = (e: Entry) => e.person?.name ?? e.showcase.name;
const entryOn = (e: Entry) => (e.person ? e.person.enabled : true);
/**
 * Weitergeben lässt sich eine Karte nur, solange das Schaufenster öffentlich und online ist (`hasDigitalCard`). Die Liste
 * zeigt aber jede eigene Karte, auch die eines Schaufensters „auf Anfrage“. Sonst verschwand sie ganz, obwohl alle
 * Angaben noch da waren (Daria, 02.12.2026: „Ich hatte noch eine individuelle Visitenkarte“).
 */
const entryShared = (e: Entry) => hasDigitalCard(e.showcase);
const entryStatus = (e: Entry) => (!entryOn(e) ? t('ausgeschaltet') : entryShared(e) ? '' : t('nicht öffentlich'));

/**
 * „Deine Visitenkarten“ (Entwurf, Daria 02.12.2026): Register wie „Deine Gruppen“. Bis die Karte von der Gruppe
 * entkoppelt ist, kommen die Karten aus den eigenen Schaufenstern (eine Personenkarte je Schaufenster).
 */
// Derselbe Name wie in der Seitenleiste (Daria, 02.12.2026: ein Name an jeder Stelle)
const TITLE = 'Deine Visitenkarten';

export default function CardList() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { currentUserId, groups } = useStore();
  const showcases = useMyShowcases();
  const [cards, setCards] = useState<Entry[] | null>(null);

  /**
   * Nur eigene Karten (Daria, 02.12.2026: „fremde Visitenkarten hier erstmal nicht anzeigen, nur meine eigenen“): die
   * eigene Personenkarte oder die Karte eines Schaufensters, in dessen Gruppe Du allein bist. Die Karte einer Gruppe
   * mit weiteren Mitgliedern gehört der Gruppe, nicht Dir; zu ihr legst Du eine eigene Karte an. Das Schaufenster
   * bleibt als Weg in der Spalte („Aber Schaufenster schon hier anzeigen“).
   */
  const alone = (s: Showcase) => (groups.find((g) => g.id === s.groupId)?.members.length ?? 2) <= 1;
  const groupsKey = groups.map((g) => `${g.id}:${g.members.length}`).join(',');

  useEffect(() => {
    if (!showcases || !currentUserId) return;
    let live = true;
    Promise.all(
      showcases.map((s) =>
        loadOwnTeamCard(s.id, currentUserId).then((p): Entry | null =>
          p ? { showcase: s, person: p } : s.founder && s.switches.karte !== false && alone(s) ? { showcase: s } : null,
        ),
      ),
    ).then(
      (all) => live && setCards(all.filter((x): x is Entry => !!x)),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `alone` liest groups, groupsKey steht dafür
  }, [showcases, currentUserId, groupsKey]);

  const { wideNav } = useDesktop();
  const indexed = wideNav && !!cards?.length;
  useDesktopContentWidth(indexed ? FEED_WALL_WIDTH : undefined);
  const [picked, setPicked] = useState('');
  const noun = { one: '1 Visitenkarte', many: '{n} Visitenkarten' };

  const open = (e: Entry) =>
    router.push({
      pathname: '/schaufenster/[id]/visitenkarte',
      params: e.person ? { id: e.showcase.slug, person: e.person.slug, k: e.person.cardKey } : { id: e.showcase.slug },
    });
  const manage = (id: string) => router.push({ pathname: '/schaufenster/[id]/meine-karte', params: { id } });
  // Die Karte des Schaufensters pflegt man im Schaufenster selbst. Das leere Formular der Personenkarte sah aus, als
  // seien ihre Angaben weg (Daria, 02.12.2026).
  const manageEntry = (e: Entry) => {
    if (e.person) return manage(e.showcase.id);
    rememberOwnShowcase(e.showcase.id);
    router.push('/schaufenster');
  };
  // Neue Karte: zur ersten eigenen Gruppe, zu der Du noch keine Karte hast (bis die Karte ohne Gruppe kommt)
  const free = cards && showcases ? showcases.find((s) => !cards.some((e) => e.showcase.id === s.id)) : undefined;

  const create = cards ? (
    <Button
      label="Neue Visitenkarte anlegen"
      disabled={!free}
      whyDisabled={() => explain('Schon zu jeder Gruppe', t('Eine Visitenkarte gehört bisher zu einer Deiner Gruppen. Zu jeder hast Du schon eine.'))}
      onPress={() => free && manage(free.id)}
    />
  ) : undefined;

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
        <Explanation question="Wozu ist eine Visitenkarte?" answer="Du teilst Name, Kontakt und Links mit einem Tipp, per QR-Code oder NFC." />
      ) : null}
      {indexed && cards ? (
        <RegisterIndex
          title={TITLE}
          head={<GroupsHead count={cards.length} noun={noun} />}
          noun="Visitenkarte"
          actions={create}
          items={cards.map((e) => ({ id: entryId(e), name: entryName(e) }))}
          picked={picked || entryId(cards[0])}
          onPick={setPicked}
          onOpen={(id) => { const e = cards.find((x) => entryId(x) === id); if (e) open(e); }}
          facts={(at) => [
            { label: 'Rolle', value: cards[at].person?.role ?? '–', share: 1.2 },
            { label: 'Schaufenster', value: cards[at].showcase.name, share: 1.4 },
            { label: 'Status', value: !entryOn(cards[at]) ? t('Aus') : entryShared(cards[at]) ? t('An') : t('Nicht öffentlich'), share: 1 },
          ]}
          // Name in jeder Zeile, Schaufenster und Gruppe der Karte mit darin (kinWays, Daria, 02.12.2026: „Auch hier, same“)
          ways={(at) => {
            const e = cards[at];
            const name = entryName(e);
            return kinWays({
              kind: 'card',
              showcase: { name: e.showcase.name, onPress: () => router.push({ pathname: '/schaufenster/[id]', params: { id: e.showcase.id } }) },
              group: { name: groups.find((g) => g.id === e.showcase.groupId)?.name ?? e.showcase.name, onPress: () => router.dismissTo(feedHref({ gruppe: e.showcase.groupId })) },
              card: { name, onPress: () => open(e) },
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
                meta={[e.person?.role, e.person ? t('bei {name}', { name: e.showcase.name }) : t('Karte des Schaufensters'), entryStatus(e)]
                  .filter(Boolean)
                  .join(' · ')}
                side={<ShowcaseLogo image={e.person?.photo ?? e.showcase.logo} size={40} />}
                openLabel={t('Visitenkarte von {name} ansehen', { name: entryName(e) })}
                onOpen={() => open(e)}
                links={
                  <>
                    <BadgeButton small label="Ansehen" icon="business-card" onPress={() => open(e)} />
                    <BadgeButton small label="Visitenkarte verwalten" icon="settings" onPress={() => manageEntry(e)} />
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
