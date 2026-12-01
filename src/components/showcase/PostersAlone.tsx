import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, Notice } from '../Content';
import { themed } from '../../theme/tokens';

/**
 * „Wer darf posten?“, solange niemand sonst in der Gruppe des Schaufensters ist (Daria, 2026-11-23): zwei Nachrichten
 * der App, dann eine Antwort zum Antippen, „Lass mich Leute einladen“. Die Antwort der App darauf führt zur Einladung.
 * Kein „Gruppe erstellen“ mehr (Daria, 2026-12-01): Jedes Schaufenster hat seine Gruppe, sie steht immer unter den Gruppen.
 * Freund:innen lädt man direkt darunter ein (TeamFromFriends).
 */
export function PostersAlone({ groupId }: { groupId: string }) {
  const [asked, setAsked] = useState(false);
  return (
    <View>
      <View style={styles.same}>
        <Notice message="Noch bist Du allein in der Gruppe." />
        <Notice message="Treten andere Deiner Gruppe bei, kannst Du ihnen hier erlauben, auch zu posten." />
      </View>
      <View style={styles.change}>
        <ChatReply label="Lass mich Leute einladen" sent={asked} onPress={() => setAsked(true)} />
      </View>
      {asked ? (
        <View style={styles.change}>
          <Notice
            message="Lade sie mit Link, QR-Code oder Code in die Gruppe ein. Wer beitritt, steht danach hier mit einem Schalter."
            action={{ label: 'Leute einladen', onPress: () => router.push(`/groups/${groupId}/invite`) }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  same: { gap: CHAT_GAP_SAME },
  change: { marginTop: CHAT_GAP_CHANGE },
}));
