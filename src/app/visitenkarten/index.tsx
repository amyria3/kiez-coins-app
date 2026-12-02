import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Button } from '../../components/Button';
import { Explanation } from '../../components/Content';
import { GroupsHead, RegisterIndex, RegisterRow } from '../../components/GroupCard';
import { useDesktopContentWidth } from '../../components/DesktopNav';
import { Icon } from '../../components/icons/Icon';
import { FEED_WALL_WIDTH, useDesktop } from '../../theme/layout';
import { BadgeButton } from '../../components/ListToggle';
import { explain } from '../../components/Nudge';
import { SubScreen } from '../../components/Screen';
import { ShowcaseLogo } from '../../components/ShowcasePlaceholder';
import { hasDigitalCard, useMyShowcases, type Showcase, type TeamCardPerson } from '../../data/showcase';
import { useStore } from '../../data/store';
import { loadOwnTeamCard } from '../../data/teamCards';
import { t } from '../../data/texts';
import { useGoBack } from '../../lib/goBack';
import { themed, color, size } from '../../theme/tokens';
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
 * „Deine Visitenkarten“ (Entwurf, Daria 02.12.2026): Register wie „Deine Gruppen“. Bis die Karte von der Gruppe
 * entkoppelt ist, kommen die Karten aus den eigenen Schaufenstern (eine Personenkarte je Schaufenster).
 */
const TITLE = 'Deine digitalen Visitenkarten';

export default function CardList() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { currentUserId } = useStore();
  const showcases = useMyShowcases();
  const [cards, setCards] = useState<Entry[] | null>(null);

  useEffect(() => {
    if (!showcases || !currentUserId) return;
    let live = true;
    Promise.all(
      showcases.map((s) =>
        loadOwnTeamCard(s.id, currentUserId).then((p): Entry | null =>
          p ? { showcase: s, person: p } : s.founder && hasDigitalCard(s) ? { showcase: s } : null,
        ),
      ),
    ).then(
      (all) => live && setCards(all.filter((x): x is Entry => !!x)),
    );
    return () => {
      live = false;
    };
  }, [showcases, currentUserId]);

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
  // Neue Karte: zur ersten eigenen Gruppe, zu der Du noch keine Karte hast (bis die Karte ohne Gruppe kommt)
  const free = cards && showcases ? showcases.find((s) => !cards.some((e) => e.showcase.id === s.id)) : undefined;

  return (
    <SubScreen
      title={indexed ? '' : TITLE}
      navigation="back"
      onLeadingPress={() => goBack()}
      actions={
        cards ? (
          <Button
            label="Neue Visitenkarte anlegen"
            disabled={!free}
            whyDisabled={() => explain('Schon zu jeder Gruppe', t('Eine Visitenkarte gehört bisher zu einer Deiner Gruppen. Zu jeder hast Du schon eine.'))}
            onPress={() => free && manage(free.id)}
          />
        ) : undefined
      }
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
          items={cards.map((e) => ({ id: entryId(e), name: entryName(e) }))}
          picked={picked || entryId(cards[0])}
          onPick={setPicked}
          onOpen={(id) => { const e = cards.find((x) => entryId(x) === id); if (e) open(e); }}
          facts={(at) => [
            { label: 'Rolle', value: cards[at].person?.role ?? '–', share: 1.2 },
            { label: 'Schaufenster', value: cards[at].showcase.name, share: 1.4 },
            { label: 'Status', value: entryOn(cards[at]) ? t('An') : t('Aus'), share: 1 },
          ]}
          ways={(at) => [
            { label: 'Visitenkarte ansehen', icon: <Icon name="business-card" size={size.icon} color={color.text.primary} />, onPress: () => open(cards[at]) },
            { label: 'Verwalten', icon: <Icon name="settings" size={size.icon} color={color.text.primary} />, onPress: () => manage(cards[at].showcase.id) },
          ]}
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
                meta={[e.person?.role, e.person ? t('bei {name}', { name: e.showcase.name }) : t('Karte des Schaufensters'), entryOn(e) ? '' : t('ausgeschaltet')]
                  .filter(Boolean)
                  .join(' · ')}
                side={<ShowcaseLogo image={e.person?.photo ?? e.showcase.logo} size={40} />}
                openLabel={t('Visitenkarte von {name} ansehen', { name: entryName(e) })}
                onOpen={() => open(e)}
                links={
                  <>
                    <BadgeButton small label="Ansehen" icon="business-card" onPress={() => open(e)} />
                    <BadgeButton small label="Visitenkarte verwalten" icon="settings" onPress={() => manage(e.showcase.id)} />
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
