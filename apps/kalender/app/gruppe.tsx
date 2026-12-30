import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { loadCalendarGroupPage, setGroupCalendar, type CalendarGroupPage } from '@kiezcoins/daten/data/groupCalendar';
import type { ShareLevel } from '@kiezcoins/daten/data/groupEntryDates';
import { useSession } from '@kiezcoins/daten/lib/session';
import { t } from '@kiezcoins/sprache/texts';
import { GroupCalendarSection, SHARE_META, useCalendarShares } from '@kiezcoins/routine/GroupCalendar';
import { InviteFan } from '@kiezcoins/routine/InviteFan';
import { Button } from '@kiezcoins/ui/components/Button';
import { Notice } from '@kiezcoins/ui/components/Content';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { calendarGroupsChanged } from '../lib/account';
import { Faces } from '../components/CalendarSources';
import { Section } from '../components/DetailSection';

/** Mitglieder je Gruppe, wie `MAX_MEMBERS` in KiezCoins und `group_max_members()` in der Datenbank */
const MAX_MEMBERS = 27;

/**
 * Gemeinsamer Kalender, geöffnet (Blatt E „Familie“): wer dazugehört und was jede Person zeigt, Einladen, darunter der
 * Abschnitt „Kalender“ aus KiezCoins (Freigabe „Was … von Deinem Kalender sieht“, zeigen, Mitteilungen, für die
 * Gründer:in an/aus und wer eintragen darf). Mitglieder verwalten, Rangliste und Schaufenster bleiben in KiezCoins.
 */
export default function GroupPage() {
  useLook();
  const goBack = useGoBack();
  const router = useRouter();
  const { session, loading } = useSession();
  const { id, neu, beigetreten } = useLocalSearchParams<{ id?: string; neu?: string; beigetreten?: string }>();
  // Gerade angelegt („Kalender teilen“): Bestätigung oben mit dem nächsten Schritt, unten ein Knopf, der den Ablauf
  // abschließt, wie „Zum Feed der Gruppe“ nach dem Gründen in KiezCoins (Maria, 2026-12-29: „Es ist kein Knopf und
  // keine Erfolgsmeldung da“). Die Einstellungen darunter speichern sofort.
  const fresh = neu === '1';
  // Gerade über eine Einladung beigetreten („Kalender beitreten“, 2026-12-30): dieselbe Bestätigung mit dem nächsten Schritt
  const joined = beigetreten === '1';
  const me = session?.user.id;
  const [group, setGroup] = useState<CalendarGroupPage | null | undefined>(undefined);
  const load = useCallback(() => {
    if (!id || !me) return;
    void loadCalendarGroupPage(id, me).then(setGroup, () => setGroup(null));
  }, [id, me]);
  useFocusEffect(load);
  const loaded = useCalendarShares({ id: id ?? '', calendarOn: group?.calendarOn });
  const [myShare, setMyShare] = useState<ShareLevel | null>(null);

  if (loading) return null;
  if (!session || !me) return <Redirect href="/willkommen" />;
  if (!id || group === null) return <Redirect href="/deine-kalender" />;
  const shares = new Map(loaded);
  if (myShare) shares.set(me, myShare);
  const members = group ? [...group.members].sort((a, b) => Number(b.userId === me) - Number(a.userId === me)) : [];
  const metaOf = (m: CalendarGroupPage['members'][number]) => {
    if (m.founder) return t('Gründer:in');
    const level = group?.calendarOn ? shares.get(m.userId) : undefined;
    return level ? t(SHARE_META[level]) : null;
  };
  return (
    <SubScreen
      title={group?.name ?? ''}
      navigation="back"
      onLeadingPress={goBack}
      backLabel="Zurück zu Deinen Kalendern"
      column={DESKTOP_MENU_WIDTH}
      actions={(fresh || joined) && group ? <Button label="Zum Kalender" variant="secondary" icon="this-way" onPress={() => router.dismissTo('/')} /> : undefined}
    >
      {group ? (
        <View style={styles.page}>
          {fresh ? <Notice message={t('Der Kalender „{name}“ ist angelegt. Lade jetzt die anderen ein.', { name: group.name })} /> : null}
          {joined ? <Notice message={t('Du bist jetzt im Kalender „{name}“. Lege fest, was die anderen von Deinem Kalender sehen.', { name: group.name })} /> : null}
          <Section label="Wer gehört dazu">
            {members.map((m) => {
              const name = m.userId === me ? t('Du') : m.name;
              const meta = metaOf(m);
              return (
                <View key={m.userId} style={styles.person}>
                  <Faces people={[{ userId: m.userId, handle: name }]} />
                  <Text noTranslate numberOfLines={1} style={[styles.name, styles.grow]}>
                    {name}
                  </Text>
                  {meta ? <Text style={styles.meta}>{meta}</Text> : null}
                </View>
              );
            })}
          </Section>
          <InviteFan group={group} max={MAX_MEMBERS} inColumn calendar />
          <GroupCalendarSection
            group={group}
            isFounder={group.founderId === me}
            shares={shares}
            onShared={setMyShare}
            inCalendar
            setCalendar={(groupId, on, editors) =>
              setGroupCalendar(groupId, on, editors).then(() => {
                load();
                calendarGroupsChanged();
              })
            }
          />
        </View>
      ) : null}
    </SubScreen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    page: { gap: space[24] },
    person: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingVertical: space[4] },
    name: { ...text.bodyLarge, color: color.text.primary },
    meta: { ...text.small, color: color.text.secondary },
    grow: { flex: 1, minWidth: 0 },
  }),
);
