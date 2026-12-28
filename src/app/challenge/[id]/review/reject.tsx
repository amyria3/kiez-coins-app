import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from '@kiezcoins/ui/components/T';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { TextField } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useChallenge, useStore } from '../../../../data/store';
import { themed, color, text } from '@kiezcoins/ui/theme/tokens';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { tAbout } from '@kiezcoins/sprache/texts';
import { useLook } from '@kiezcoins/ui/theme/look';
import { feedHref } from '../../../../lib/feedLink';

/** Route `challenge/[id]/review/reject` (Modal). Figma: `challenge/review/reject`. */
export default function RejectScreen() {
  useLook();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const goBack = useGoBack();
  const { dispatch } = useStore();
  const { challenge, assignee } = useChallenge(id);
  const [reason, setReason] = useState('');
  const [showError, setShowError] = useState(false);

  if (!challenge || !assignee) return null;

  const confirmAnyway = () => {
    dispatch({ type: 'confirm', id: challenge.id });
    if (challenge.bountyAmount) router.replace(`/challenge/${challenge.id}/review/success`);
    else router.dismissTo(feedHref());
  };

  const sendBack = () => {
    if (!reason.trim()) {
      setShowError(true);
      return;
    }
    dispatch({ type: 'reject', id: challenge.id, reason: reason.trim() });
    router.dismissTo(feedHref());
  };

  return (
    <SubScreen
      title="Erledigung ablehnen"
      navigation="close"
      onLeadingPress={goBack}
      actions={
        <>
          <Button label="Trotzdem bestätigen" onPress={confirmAnyway} />
          <Button label="Aufgabe zurücksenden" variant="signal" onPress={sendBack} />
          <Button
            label="Missbrauch melden"
            variant="danger"
            onPress={() => router.push(`/user/${assignee.id}/report?challengeId=${challenge.id}`)}
          />
        </>
      }
    >
      <Text style={styles.title}>Was fehlt noch?</Text>
      <TextField
        label="Begründung"
        helperText={tAbout(assignee, 'Pflichtfeld, max. 280 Zeichen. {name} sieht Deine Begründung.', { name: assignee.firstName })}
        error={showError && !reason.trim() ? 'Bitte begründe Deine Entscheidung nach bestem Wissen und Gewissen. Sei ermutigend und konstruktiv.' : undefined}
        value={reason}
        onChangeText={setReason}
        maxLength={280}
        multiline
      />
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  title: { ...text.title, color: color.text.primary },
}));
