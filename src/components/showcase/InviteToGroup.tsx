import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup, Notice, QuestionHint } from '@kiezcoins/ui/components/Content';
import { TextField } from '@kiezcoins/ui/components/Form';
import { InviteFan } from '../InviteFan';
import { Text } from '@kiezcoins/ui/components/T';
import { groupInviteCandidates, inviteToGroup, pendingGroupInvites, withdrawGroupInvite } from '../../data/groupInvites';
import { useStore } from '../../data/store';
import type { Group, User } from '../../data/types';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';

/** Mehr Treffer zeigt die Suche nicht; wer fehlt, tippt weiter */
const MAX_HITS = 8;

/**
 * „In die Gruppe einladen“ unter „Wer darf posten?“ (Daria, 2026-12-01). Ersetzt „Freund:innen ins Team holen“: Das Team
 * besteht aus Gruppenmitgliedern, eingeladen wird in die Gruppe.
 * - Suche nach Namen unter allen, die die Gründer:in schon kennt (Entscheidung „Alle, die Du schon kennst“), dann
 *   „Einladen“: Die Person bekommt eine Push-Nachricht und nimmt unter „Deine Gruppen“ an. Fremde findet die Suche nicht.
 * - Darunter dieselben Wege wie überall für Gruppen, als Fan „Einladen“ (InviteFan): teilen, QR-Code, Passcode, Link.
 *   Keine neuen Wege (Daria: „Alles was Sinn ergibt und konsistent ist“).
 * Ohne Feld steht die Liste der offenen Einladungen da. Zeilen wie die „Anfragen“ unter „Sichtbarkeit“.
 * Lädt die Liste nicht, fehlt die Suche, Link und QR-Code bleiben. Im Beispielmodus nur Link und QR-Code.
 */
export function InviteToGroup({ group }: { group: Group }) {
  const { mode } = useStore();
  const [known, setKnown] = useState<User[] | null>(null);
  const [invited, setInvited] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'live') return;
    groupInviteCandidates(group.id).then(setKnown);
    pendingGroupInvites(group.id).then((ids) => setInvited(ids ?? []));
  }, [mode, group.id, group.members.length]);

  const invite = async (userId: string) => {
    setBusy(userId);
    setFailed(null);
    try {
      await inviteToGroup(group.id, userId);
      setInvited((list) => [...list, userId]);
    } catch (error) {
      setFailed((error as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const withdraw = async (userId: string) => {
    if (await withdrawGroupInvite(group.id, userId)) setInvited((list) => list.filter((x) => x !== userId));
  };

  const q = query.trim().toLowerCase();
  const shown = (known ?? []).filter((u) => (q ? u.name.toLowerCase().includes(q) : invited.includes(u.id))).slice(0, MAX_HITS);

  return (
    <>
      {known ? (
        <FieldGroup heading label="In die Gruppe einladen">
          <QuestionHint
            question="Wen finde ich hier?"
            answer="Alle, die Du schon kennst: Deine Freund:innen, Menschen, deren Anfrage zum Folgen Du angenommen hast, und alle, die mit Dir in einer anderen Gruppe sind. Alle anderen lädst Du mit Link oder QR-Code ein."
          />
          <TextField label="Name suchen" value={query} onChangeText={setQuery} autoCapitalize="none" autoCorrect={false} returnKeyType="search" />
          {shown.map((u) => (
            <View key={u.id} style={styles.row}>
              <Text noTranslate style={styles.name} numberOfLines={1}>
                {u.name}
              </Text>
              {invited.includes(u.id) ? (
                <>
                  <Pressable onPress={() => withdraw(u.id)} hitSlop={8} accessibilityRole="button">
                    <Text style={styles.link}>Zurückziehen</Text>
                  </Pressable>
                  <Text style={styles.meta}>Eingeladen</Text>
                </>
              ) : (
                <Button label="Einladen" variant="secondary" busy={busy === u.id} onPress={() => invite(u.id)} />
              )}
            </View>
          ))}
          {q && !shown.length ? <Text style={styles.meta}>Niemand gefunden. Lade mit Link oder QR-Code ein.</Text> : null}
          {failed ? <Notice variant="warning" message={failed} /> : null}
        </FieldGroup>
      ) : null}
      {/* Dieselben Wege wie auf der Gruppenseite, als Fan unter derselben Überschrift */}
      <FieldGroup heading label="Freund:innen und Familie einladen">
        <InviteFan group={group} inColumn />
      </FieldGroup>
    </>
  );
}

const styles = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  name: { ...text.body, flex: 1, color: color.text.primary },
  link: { ...text.caption, color: color.text.secondary, textDecorationLine: 'underline' },
  meta: { ...text.caption, color: color.text.secondary },
}));
