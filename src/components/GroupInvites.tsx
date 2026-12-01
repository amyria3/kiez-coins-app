import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Button } from './Button';
import { FieldGroup, Notice } from './Content';
import { ShowcaseLogo } from './ShowcasePlaceholder';
import { Text } from './T';
import { acceptGroupInvite, myGroupInvites, withdrawGroupInvite, type GroupInvite } from '../data/groupInvites';
import { useStore } from '../data/store';
import { t } from '../data/texts';
import { themed, color, size, space, text } from '../theme/tokens';

/**
 * „Einladungen“ oben unter „Deine Gruppen“ (Daria, 2026-12-01, Team-Einladung, Migration 20261201000400). Aufbau wie
 * die Freundschaftsanfragen unter „Meine Kontakte“: Zeile mit Bild und Name, darunter „Annehmen“ und „Ablehnen“.
 * Nach dem Annehmen lädt die App die Gruppen neu; die Gruppe steht dann in der Liste darunter.
 */
export function GroupInvites() {
  const { mode, currentUserId, load } = useStore();
  const [invites, setInvites] = useState<GroupInvite[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  // Beim Öffnen der Seite neu holen, z. B. nach einer Push-Nachricht
  useFocusEffect(
    useCallback(() => {
      if (mode === 'live') myGroupInvites().then(setInvites);
    }, [mode]),
  );

  if (!invites.length) return null;

  const drop = (groupId: string) => setInvites((list) => list.filter((i) => i.groupId !== groupId));
  const accept = async (invite: GroupInvite) => {
    setBusy(invite.groupId);
    setFailed(null);
    try {
      await acceptGroupInvite(invite.groupId);
      drop(invite.groupId);
      load(currentUserId);
    } catch (error) {
      setFailed((error as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const decline = async (invite: GroupInvite) => {
    if (await withdrawGroupInvite(invite.groupId, currentUserId)) drop(invite.groupId);
  };

  return (
    <FieldGroup heading label="Einladungen">
      {invites.map((invite) => (
        <View key={invite.groupId} style={styles.item}>
          <View style={styles.row}>
            <ShowcaseLogo image={invite.logo} size={size.avatar} />
            <View style={styles.info}>
              <Text noTranslate style={styles.name} numberOfLines={1}>
                {invite.label}
              </Text>
              <Text style={styles.meta}>
                {invite.showcaseId
                  ? t('{name} lädt Dich ins Team ein. Du darfst dann im Schaufenster posten.', { name: invite.invitedByName })
                  : t('{name} lädt Dich in die Gruppe ein.', { name: invite.invitedByName })}
              </Text>
            </View>
          </View>
          <View style={styles.buttons}>
            <Button label="Annehmen" busy={busy === invite.groupId} onPress={() => accept(invite)} style={styles.flex} />
            <Button label="Ablehnen" variant="secondary" onPress={() => decline(invite)} />
          </View>
        </View>
      ))}
      {failed ? <Notice variant="warning" message={failed} /> : null}
    </FieldGroup>
  );
}

const styles = themed(() => StyleSheet.create({
  // Wie AuthorRow und die Anfragen unter „Meine Kontakte“ (account/friends.tsx)
  item: { gap: space[8] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[8], paddingTop: space[8], paddingBottom: space[12] },
  info: { flex: 1, gap: space[2] },
  name: { ...text.bodyStrong, color: color.text.primary },
  meta: { ...text.caption, color: color.text.secondary },
  buttons: { flexDirection: 'row', gap: space[8] },
  flex: { flex: 1 },
}));
