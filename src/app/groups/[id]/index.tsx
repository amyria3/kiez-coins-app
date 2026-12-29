import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@kiezcoins/ui/components/T';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { Avatar } from '../../../components/AuthorRow';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup, Notice, SettingsSections } from '@kiezcoins/ui/components/Content';
import { SwitchRow, TextField } from '@kiezcoins/ui/components/Form';
import { useSaveMarks } from '@kiezcoins/ui/components/SaveMark';
import { useCallback, useRef, useState } from 'react';
import { InviteFan } from '../../../components/InviteFan';
import { GroupFromOutside, GroupLevelSection } from '../../../components/groups/GroupLevel';
import { GroupCalendarSection, SHARE_META, useCalendarShares } from '@kiezcoins/routine/GroupCalendar';
import type { ShareLevel } from '@kiezcoins/daten/data/groupCalendar';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { ShowcaseLink } from '../../../components/ShowcaseLink';
import { ShowcaseCardSwitch } from '../../../components/showcase/ShowcaseFunctions';
import { setShowcaseCard, showcaseOfGroup, type Showcase } from '../../../data/showcase';
import { errorText } from '../../../data/remote';
import { MAX_MEMBERS, SHOWCASE_KEEP_DAYS } from '../../../data/groups';
import { formatDateLong } from '../../../data/format';
import { useStore } from '../../../data/store';
import type { Group, User } from '../../../data/types';
import { themed, color, radius, space, text, shapes } from '@kiezcoins/ui/theme/tokens';
import { t, tAbout } from '@kiezcoins/sprache/texts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { setQuickAccess, turnOnGroups, useQuickAccess } from '../../../data/features';
import { quickLabel } from '../../../components/TabBar';
import { useLook } from '@kiezcoins/ui/theme/look';
import { feedHref } from '../../../lib/feedLink';
import { useSettingsWidth } from '@kiezcoins/ui/components/desktopColumns';

/**
 * Route `groups/[id]`: Mitglieder, Einladung per QR-Code oder Link und Passcode, unten „Zurück zum Feed“.
 * Die Gründerin entfernt Mitglieder und überträgt ihre Rolle (Mitglied antippen).
 * In den Gruppeneinstellungen schaltet sie die Rangliste ein und aus. Die Rangliste selbst steht in
 * „Was Du so machst“ unter „In Gruppen“ (UX-Audit, Daria, 27.10.2026); hier stehen die Mitglieder nach Beitritt.
 */
export default function GroupDetail() {
  useLook();
  useSettingsWidth();
  const { id, neu, beigetreten } = useLocalSearchParams<{ id: string; neu?: string; beigetreten?: string }>();
  // Gerade beigetreten oder gegründet (Code, Einladungslink, neue Gruppe): Es gibt kein Zurück, der Knopf führt nach
  // vorn in den Feed der Gruppe (Daria, 01.12.2026: „I should be able to go forward to this groups feed“)
  const fresh = neu === '1';
  const { allGroups: groups } = useStore();
  const group = groups.find((g) => g.id === id);

  // Nicht dabei: bei „Etwas exklusiver“ Name und „Beitritt anfragen“, sonst der bisherige Satz (Daria, 02.12.2026)
  if (!group) return <GroupFromOutside id={id} />;
  return <GroupPage group={group} fresh={fresh} beigetreten={beigetreten} />;
}

function GroupPage({ group, fresh, beigetreten }: { group: Group; fresh: boolean; beigetreten?: string }) {
  const router = useRouter();
  const goBack = useGoBack();
  const { users, currentUserId, groupApi, allGroups: groups } = useStore();
  // Was jedes Mitglied vom eigenen Kalender zeigt (Maria, 2026-12-28); die eigene Wahl gilt sofort in der Liste
  const loadedShares = useCalendarShares(group);
  const [myShare, setMyShare] = useState<ShareLevel | null>(null);
  const shares = new Map(loadedShares);
  if (myShare && currentUserId) shares.set(currentUserId, myShare);

  const isFounder = group.founderId === currentUserId;
  const showRanks = group.showLeaderboard;
  const userOf = (userId: string): User =>
    users.find((u) => u.id === userId) ?? { id: userId, name: 'Unbekannt', firstName: 'Unbekannt' };

  // Gibt zurück, ob es geklappt hat (für „Gespeichert ✓“ am Motto)
  const run = async (action: () => Promise<void>, failTitle: string) => {
    try {
      await action();
      return true;
    } catch (error) {
      Alert.alert(failTitle, (error as Error).message);
      return false;
    }
  };

  // Schaufenster ausschalten (Daria, 2026-12-01): sofort offline, nach 120 Tagen gelöscht. Weil am Ende Inhalte
  // verschwinden, fragt die App vorher; Einschalten geht ohne Frage.
  const switchShowcase = (on: boolean) => {
    if (on) return run(() => groupApi.setShowcaseOn(group.id, true), 'Nicht gespeichert');
    Alert.alert(
      t('Schaufenster ausschalten?'),
      t('Ein bestehendes Schaufenster geht sofort offline. Nur die Mitglieder sehen es noch. Bleibt es {days} Tage aus, wird es mit allen Posts und Terminen gelöscht. Die Gruppe bleibt.', { days: SHOWCASE_KEEP_DAYS }),
      [
        { text: t('Abbrechen'), style: 'cancel' },
        { text: t('Ausschalten'), style: 'destructive', onPress: () => run(() => groupApi.setShowcaseOn(group.id, false), 'Nicht gespeichert') },
      ],
    );
  };

  // Tippen auf ein Mitglied führt zum Profil, dort geht die Freundschaftsanfrage (Daria, 2026-11-16).
  // Initiator:innen bekommen das Profil als ersten Punkt im Menü.
  const openProfile = (userId: string) => router.push({ pathname: '/user/[id]', params: { id: userId } });
  const memberMenu = (userId: string) => {
    if (userId === currentUserId) return;
    if (!isFounder) return openProfile(userId);
    const name = userOf(userId).name;
    Alert.alert(name, undefined, [
      { text: 'Profil ansehen', onPress: () => openProfile(userId) },
      {
        text: 'Rolle übertragen',
        onPress: () =>
          Alert.alert('Rolle übertragen?', tAbout(userOf(userId), '{name} kann dann Mitglieder entfernen. Du bleibst Mitglied.', { name }), [
            { text: 'Abbrechen', style: 'cancel' },
            { text: 'Übertragen', onPress: () => run(() => groupApi.transferFounder(group.id, userId), 'Nicht übertragen') },
          ]),
      },
      {
        text: 'Aus der Gruppe entfernen',
        style: 'destructive',
        onPress: () =>
          Alert.alert(t('{name} entfernen?', { name }), 'Die Edensteine bleiben im Verlauf erhalten.', [
            { text: 'Abbrechen', style: 'cancel' },
            { text: 'Entfernen', style: 'destructive', onPress: () => run(() => groupApi.removeMember(group.id, userId), 'Nicht entfernt') },
          ]),
      },
      { text: 'Abbrechen', style: 'cancel' },
    ]);
  };

  const leave = () => {
    const alone = group.members.length === 1;
    if (isFounder && !alone) {
      Alert.alert('Erst die Rolle übertragen', 'Tippe ein Mitglied an und übertrage ihm Deine Rolle. Danach kannst Du die Gruppe verlassen.');
      return;
    }
    Alert.alert(
      alone ? 'Gruppe auflösen?' : 'Gruppe verlassen?',
      alone
        ? 'Du bist allein in der Gruppe. Sie verschwindet samt We-Challenges. Das lässt sich nicht rückgängig machen.'
        : 'Deine Edensteine bleiben im Verlauf der Gruppe erhalten.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: alone ? 'Auflösen' : 'Verlassen',
          style: 'destructive',
          onPress: () =>
            run(async () => {
              await groupApi.leave(group.id);
              goBack();
            }, 'Hat nicht geklappt'),
        },
      ],
    );
  };

  return (
    <SubScreen
      title={group.name}
      // Stift = direkt bearbeiten (Daria, 2026-12-02: „Stift hier“): die Überschrift wird zum Eingabefeld
      rename={isFounder ? { label: 'Namen ändern', maxLength: 40, onSave: (name) => run(() => groupApi.setName(group.id, name), 'Nicht gespeichert') } : undefined}
      // Motto direkt unter dem Titel (Daria, 2026-12-02); die Initiator:in hat dort das Feld
      subtitle={isFounder ? undefined : group.motto}
      navigation="back"
      // Der Pfeil sagt, wohin er führt, und führt immer zur Liste (Daria, 02.12.2026: „Zurück zu den anderen Gruppen“)
      backLabel={groups.length > 1 ? 'Zurück zu den anderen Gruppen' : 'Zurück zu Deinen Gruppen'}
      onLeadingPress={() => router.dismissTo('/groups')}
      // Daria, 27.10.2026: „Aufgabe erstellen“ und „Aufgaben ansehen“ entfallen, unten steht nur noch der Weg zurück zum Feed
      // Daria, 07.11.2026: „Zurück zum Feed“ öffnet den Reiter Gruppen mit dieser Gruppe
      actions={
        <Button
          label={fresh ? 'Zum Feed der Gruppe' : 'Zurück zum Feed'}
          variant="secondary"
          icon="this-way"
          iconFlip={!fresh}
          onPress={async () => {
            await turnOnGroups(currentUserId);
            router.dismissTo(feedHref({ gruppe: group.id }));
          }}
        />
      }
    >
      {/* Gerade per Code oder Link beigetreten: Bestätigung vom System, knapp und sachlich (Daria, 02.12.2026: „eine
          Systemmeldung nach der Anmeldung, wie ‚Du bist der Gruppe … beigetreten‘“). Der Weg weiter steht im Knopf unten. */}
      {fresh && beigetreten === '1' ? <Notice message={t('Du bist der Gruppe „{name}“ beigetreten.', { name: group.name })} /> : null}
      {isFounder ? <MottoField value={group.motto ?? ''} onSave={(motto) => run(() => groupApi.setMotto(group.id, motto), 'Nicht gespeichert')} /> : null}

      {/* Abschnitte wie auf „Funktionen“: große Überschriften, 40 dazwischen (SettingsSections, Daria, 2026-12-02) */}
      <SettingsSections>
      {/* Die Zahl steht als Überschrift über der Liste, nicht noch einmal unter dem Titel (Daria, 2026-12-02) */}
      <FieldGroup heading label={t('{members} von {MAX_MEMBERS} Mitgliedern', { members: group.members.length, MAX_MEMBERS })}>
        <View style={styles.list}>
          {group.members.map((member) => {
            const user = userOf(member.userId);
            const me = member.userId === currentUserId;
            return (
              <Pressable
                key={member.userId}
                accessibilityRole={me ? undefined : 'button'}
                accessibilityLabel={me ? t('Du') : user.name}
                accessibilityHint={me ? undefined : isFounder ? t('Öffnet das Menü mit Profil, Rolle und Entfernen') : t('Öffnet das Profil')}
                onPress={() => memberMenu(member.userId)}
                disabled={me}
                style={({ pressed }) => [styles.row, me && styles.rowMe, pressed && styles.pressed]}
              >
                <Avatar user={user} diameter={32} />
                <View style={styles.flex}>
                  <Text noTranslate style={styles.name} numberOfLines={1}>
                    {me ? t('Du') : user.name}
                  </Text>
                  {member.role === 'founder' ? (
                    // Initiator:in nach dem Geschlecht der Person (Daria, 24.10.2026)
                    <Text style={styles.meta}>{me ? t('Gründer:in') : tAbout(user, 'Gründer:in')}</Text>
                  ) : null}
                  {/* Was die Person vom eigenen Kalender zeigt (Mockup Blatt E), nur mit gemeinsamem Kalender */}
                  {group.calendarOn && shares.get(member.userId) ? (
                    <Text style={styles.meta}>{t(SHARE_META[shares.get(member.userId)!])}</Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.note}>
          {isFounder
            ? 'Tippe ein Mitglied an, um sein Profil zu sehen, es zu entfernen oder ihm Deine Rolle zu geben.'
            : 'Tippe ein Mitglied an, um sein Profil zu sehen und es als Freund:in anzufragen.'}
        </Text>
      </FieldGroup>

      {/* Sichtbarkeit (Daria, 2026-12-01: „kann nicht mal den Status einsehen“; seit 02.12.2026 zwei Stufen): Die
          Gründer:in wählt „Konspirativ“ oder „Etwas exklusiver“, alle anderen sehen den Stand. Darunter die Anfragen. */}
      <GroupLevelSection group={group} isFounder={isFounder} />

      {/* Gemeinsamer Kalender (Maria, 2026-12-28): Familie, Paar oder Gruppe teilen Termine und Aufgaben */}
      <GroupCalendarSection group={group} isFounder={isFounder} shares={shares} onShared={setMyShare} setCalendar={groupApi.setCalendar} />

      {/* Rangliste nur für die Initiator:in, den Schnellzugriff stellt jedes Mitglied für sich ein */}
      <FieldGroup heading label="Gruppeneinstellungen">
        {isFounder ? (
          <>
            <SwitchRow
              label="Rangliste anzeigen"
              description={
                showRanks
                  ? 'Alle in der Gruppe sehen in „Was Du so machst“, wer wie viele Edensteine hat.'
                  : 'Alle in der Gruppe sehen in „Was Du so machst“ nur ihre eigenen Edensteine.'
              }
              value={showRanks}
              onValueChange={(show) => run(() => groupApi.setLeaderboard(group.id, show), 'Nicht gespeichert')}
            />
            {/* Schaufenster an oder aus (Daria, 2026-12-01: „Nicht jede Gruppe braucht ein Schaufenster“). Aus heißt
                offline, nicht gelöscht: Löschen steht weiter im Schaufenster unter „Einstellungen“. */}
            {group.showcaseOn !== undefined ? (
              <SwitchRow
                label="Schaufenster"
                description={
                  group.showcaseOn
                    ? 'Die Gruppe kann ein Schaufenster haben. Wer es sieht, stellst Du im Schaufenster ein.'
                    : group.showcaseOffAt
                      ? t('Kein Schaufenster. Ein bestehendes Schaufenster ist offline. Nur die Mitglieder sehen es noch. Am {date} wird es mit allen Posts und Terminen gelöscht, außer Du schaltest es vorher wieder ein.', {
                          date: formatDateLong(new Date(new Date(group.showcaseOffAt).getTime() + SHOWCASE_KEEP_DAYS * 86_400_000).toISOString()),
                        })
                      : t('Kein Schaufenster. Ein bestehendes Schaufenster ist offline. Nur die Mitglieder sehen es noch. Nach {days} Tagen wird es mit allen Posts und Terminen gelöscht.', { days: SHOWCASE_KEEP_DAYS })
                }
                value={group.showcaseOn}
                onValueChange={switchShowcase}
              >
                {/* Was es nur mit Schaufenster gibt, steht darunter (UX-Regeln › Schalter) */}
                {group.showcaseOn ? <GroupCardSwitch groupId={group.id} /> : null}
              </SwitchRow>
            ) : null}
          </>
        ) : null}
        <QuickAccessSwitch groupId={group.id} />
      </FieldGroup>

      {/* Schaufenster, erstmal nur für Moderatorinnen (Daria, 2026-11-10) */}
      <ShowcaseLink group={group} isFounder={isFounder} />

      {/* Einladen als Fan wie im leeren Gruppenfeed, mit der Überschrift der früheren Einladungsseite (Daria, 02.12.2026) */}
      <FieldGroup heading label="Freund:innen und Familie einladen">
        <InviteFan group={group} inColumn />
      </FieldGroup>

      {/* Eigener Abschnitt, 40 Abstand wie zwischen allen Abschnitten (SettingsSections): Direkt unter dem Fan sähe er
          aus wie dessen nächster Knopf (Daria, 02.12.2026: „gehört's jetzt zum Fan oder nicht – unklar“) */}
      <Button
        label={isFounder && group.members.length === 1 ? 'Gruppe auflösen' : 'Gruppe verlassen'}
        variant="danger"
        onPress={leave}
      />
      </SettingsSections>
    </SubScreen>
  );
}

/**
 * Gruppe als Schnellzugriff in der Leiste unten (Daria, 01.12.2026: „Das ist meine primäre Gruppe … ich sollte hier
 * jetzt zum Schnellmenü unten hinzufügen können“). Derselbe eine Platz wie für Schaufenster und Visitenkarte
 * (QuickAccessChoice): Einschalten ersetzt, was dort lag, und sagt das vorher. Gespeichert auf dem Gerät, pro Konto.
 */
function QuickAccessSwitch({ groupId }: { groupId: string }) {
  const { currentUserId, allGroups } = useStore();
  const quick = useQuickAccess();
  if (!currentUserId) return null;
  const on = quick?.kind === 'group' && quick.id === groupId;
  const other = quick && !on ? quickLabel(quick, allGroups) : undefined;
  return (
    <SwitchRow
      label={t('Schnellzugriff in der Leiste unten')}
      description={
        other
          ? t('Am Handy ein Knopf zwischen Chats und Menü. Er führt mit einem Fingertipp in diese Gruppe. Er ersetzt „{name}“.', { name: other })
          : t('Am Handy ein Knopf zwischen Chats und Menü. Er führt mit einem Fingertipp in diese Gruppe.')
      }
      value={on}
      onValueChange={(v) => setQuickAccess(currentUserId, v ? { kind: 'group', id: groupId } : null)}
    />
  );
}

/**
 * Digitale Visitenkarte der Gruppe an oder aus, derselbe Schalter wie unter Schaufenster › Funktionen (Daria, 2026-12-02:
 * vorhandene Optionen in den Gruppeneinstellungen schalten). Ohne Schaufenster gibt es keine Karte und keinen Schalter.
 */
function GroupCardSwitch({ groupId }: { groupId: string }) {
  const [showcase, setShowcase] = useState<Showcase | undefined>(undefined);
  const [on, setOn] = useState<boolean | undefined>(undefined);
  const [failed, setFailed] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      showcaseOfGroup(groupId).then(
        (s) => {
          if (!alive) return;
          setShowcase(s);
          setOn(s?.switches.karte);
          setFailed(null);
        },
        (error) => alive && setFailed(errorText(error)),
      );
      return () => {
        alive = false;
      };
    }, [groupId]),
  );
  if (failed) return <Notice variant="warning" message={failed} />;
  if (!showcase || on === undefined) return null;
  return (
    <ShowcaseCardSwitch
      isPublic={showcase.visibility === 'public'}
      online={showcase.switches.online}
      value={on}
      onValueChange={async (next) => {
        setOn(next);
        if (!(await setShowcaseCard(showcase.id, next))) {
          setOn(!next);
          setFailed(t('Nicht gespeichert. Das liegt bei uns, nicht an Dir.'));
        }
      }}
    />
  );
}

/**
 * Motto unter dem Namen im Gruppen-Kopf (Daria, 2026-11-17); speichert beim Verlassen des Felds und zeigt dann
 * „Gespeichert ✓“ (Live speichern, Maria Arkadieff, 2026-12-21)
 */
function MottoField({ value, onSave }: { value: string; onSave: (motto: string) => Promise<boolean> }) {
  const [motto, setMotto] = useState(value);
  // Zuletzt gespeichert: Verlassen ohne Änderung schreibt nichts, auch bevor die Gruppe neu geladen ist
  const saved = useRef(value);
  const saves = useSaveMarks();
  return (
    <TextField
      label="Motto"
      helperText="Eine Zeile unter dem Namen der Gruppe, für alle in der Gruppe sichtbar."
      placeholder="z. B. Gemeinsam wird der Keller leer"
      value={motto}
      onChangeText={setMotto}
      maxLength={80}
      returnKeyType="done"
      saveState={saves.mark('motto')}
      onBlur={() => {
        const next = motto.trim();
        if (next === saved.current.trim()) return;
        saves.track(
          'motto',
          onSave(motto).then((ok) => {
            if (ok) saved.current = next;
            return ok;
          }),
        );
      }}
    />
  );
}

const styles = themed(() => StyleSheet.create({
  list: { gap: space[8] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[12],
    paddingVertical: space[12],
    paddingHorizontal: space[12],
    borderRadius: radius.md,
    backgroundColor: color.bg.surface,
  },
  // Bei Nacht als hellere Fläche statt Rahmen (`shapes`, 2026-11-30)
  rowMe: shapes.outlined ? { borderWidth: 1, borderColor: color.accent.confirmation } : { backgroundColor: shapes.strong },
  pressed: { opacity: 0.7 },
  flex: { flex: 1, gap: space[2] },
  name: { ...text.bodyStrong, color: color.text.primary },
  meta: { ...text.meta, color: color.text.secondary },
  // Sätze stehen in der Schrift des Texts, Mono nur für Angaben wie Zeit, Ort und Zählung (Daria, 2026-11-29)
  note: { ...text.caption, color: color.text.secondary },
}));
