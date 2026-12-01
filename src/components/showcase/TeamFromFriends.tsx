import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { Button } from '../Button';
import { FieldGroup, Notice, QuestionHint } from '../Content';
import { Text } from '../T';
import { inviteToGroup, pendingGroupInvites, withdrawGroupInvite } from '../../data/groupInvites';
import { loadFriends } from '../../data/remote';
import { useStore } from '../../data/store';
import type { User } from '../../data/types';
import { themed, color, space, text } from '../../theme/tokens';

/**
 * „In die Gruppe einladen“ unter „Wer darf posten?“ (Daria, 2026-12-01: Das Team besteht aus Gruppenmitgliedern;
 * eingeladen werden Freund:innen oder auch andere, „das ist egal“. Freund:innen stehen zum Antippen da, alle anderen
 * kommen über Link oder Code der Gruppe, deshalb darunter „Link oder Code teilen“. Entscheidung „Eigene Einladung zum
 * Annehmen“): Freund:innen, die noch nicht in der Gruppe sind, mit „Einladen“. Wer annimmt, steht danach oben mit
 * eingeschaltetem Schalter. Zeilen wie die „Anfragen“ unter „Sichtbarkeit“: Name, rechts der Knopf.
 * Ohne Migration 20261201000400 oder im Beispielmodus fehlt der Abschnitt.
 */
export function TeamFromFriends({ groupId, memberIds }: { groupId: string; memberIds: string[] }) {
  const { mode, currentUserId } = useStore();
  const [friends, setFriends] = useState<User[] | null>(null);
  const [invited, setInvited] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'live') return;
    loadFriends(currentUserId).then((l) => setFriends(l?.friends ?? []), () => setFriends([]));
    pendingGroupInvites(groupId).then(setInvited);
  }, [mode, currentUserId, groupId]);

  const candidates = (friends ?? []).filter((f) => !memberIds.includes(f.id));
  if (mode !== 'live' || invited === null) return null;

  const invite = async (userId: string) => {
    setBusy(userId);
    setFailed(null);
    try {
      await inviteToGroup(groupId, userId);
      setInvited((list) => [...(list ?? []), userId]);
    } catch (error) {
      setFailed((error as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const withdraw = async (userId: string) => {
    if (await withdrawGroupInvite(groupId, userId)) setInvited((list) => (list ?? []).filter((x) => x !== userId));
  };

  return (
    <FieldGroup label="In die Gruppe einladen">
      <QuestionHint question="Was passiert nach dem Einladen?" answer="Sie bekommen eine Einladung in die Gruppe. Nehmen sie an, dürfen sie gleich posten." />
      {candidates.map((f) => {
        const pending = invited.includes(f.id);
        return (
          <View key={f.id} style={styles.row}>
            <Text noTranslate style={styles.name} numberOfLines={1}>
              {f.name}
            </Text>
            {pending ? (
              <>
                <Pressable onPress={() => withdraw(f.id)} hitSlop={8} accessibilityRole="button">
                  <Text style={styles.link}>Zurückziehen</Text>
                </Pressable>
                <Text style={styles.meta}>Eingeladen</Text>
              </>
            ) : (
              <Button label="Einladen" variant="secondary" busy={busy === f.id} onPress={() => invite(f.id)} />
            )}
          </View>
        );
      })}
      {failed ? <Notice variant="warning" message={failed} /> : null}
      <Button label="Link oder Code teilen" variant="secondary" icon="friends" onPress={() => router.push(`/groups/${groupId}/invite`)} />
    </FieldGroup>
  );
}

const styles = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  name: { ...text.body, flex: 1, color: color.text.primary },
  link: { ...text.caption, color: color.text.secondary, textDecorationLine: 'underline' },
  meta: { ...text.caption, color: color.text.secondary },
}));
