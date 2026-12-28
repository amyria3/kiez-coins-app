import { StyleSheet, View } from 'react-native';

import { CHAT_GAP_SAME, Notice } from '@kiezcoins/ui/components/Content';
import { themed } from '@kiezcoins/ui/theme/tokens';

/**
 * „Wer darf posten?“, solange niemand sonst in der Gruppe des Schaufensters ist (Daria, 2026-11-23): zwei Nachrichten
 * der App. Kein „Gruppe erstellen“ mehr (Daria, 2026-12-01): Jedes Schaufenster hat seine Gruppe.
 * Die Antwort „Lass mich Leute einladen“ mit dem Sprung zur Einladungsseite ist weg (2026-12-01): Einladen per Namen,
 * QR-Code und Link steht jetzt direkt darunter (InviteToGroup), der Umweg hätte dasselbe ein zweites Mal gezeigt.
 */
export function PostersAlone() {
  return (
    <View style={styles.same}>
      <Notice message="Noch bist Du allein in der Gruppe." />
      <Notice message="Treten andere Deiner Gruppe bei, kannst Du ihnen hier erlauben, auch zu posten." />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  same: { gap: CHAT_GAP_SAME },
}));
