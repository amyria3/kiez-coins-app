import { StyleSheet, View } from 'react-native';
import { Text } from '@kiezcoins/ui/components/T';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { AuthorRow } from '../../../../components/AuthorRow';
import { StatusBadge } from '../../../../components/Badges';
import { Button } from '@kiezcoins/ui/components/Button';
import { QuestionHint } from '@kiezcoins/ui/components/Content';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { formatCents, formatDayMonth, formatEuro } from '../../../../data/format';
import { payoutOf } from '../../../../data/coins';
import { useChallenge, useStore } from '../../../../data/store';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import { tAbout } from '@kiezcoins/sprache/texts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/** Route `challenge/[id]/received` (Push). Figma: `challenge/payment`, Empfang der Coins bestätigen. */
export default function PaymentScreen() {
  useLook();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const goBack = useGoBack();
  const { dispatch, currentUserId } = useStore();
  const { challenge, author } = useChallenge(id);

  if (!challenge || !author || !challenge.bountyAmount) return null;

  const received = () => {
    dispatch({ type: 'confirmReceived', id: challenge.id });
    router.replace(`/challenge/${challenge.id}/received/success`);
  };

  // Mehrere Personen: Dein Anteil und wann er als bezahlt markiert wurde (Migration 20261028000400)
  const line = payoutOf(challenge, currentUserId);
  const markedAt = line?.paidMarkedAt ?? challenge.paidMarkedAt;
  const day = markedAt ? formatDayMonth(markedAt) : undefined;
  const bountyAmount = line ? formatCents(line.amountCents) : formatEuro(challenge.bountyAmount);

  return (
    <SubScreen
      title="Coins"
      navigation="back"
      onLeadingPress={goBack}
      actions={
        <>
          <Button label="Ja, erhalten" onPress={received} />
          <Button
            label="Nein, nicht erhalten"
            variant="secondary"
            onPress={() => router.push(`/user/${author.id}/report?challengeId=${challenge.id}&reason=not_paid`)}
          />
        </>
      }
    >
      <AuthorRow user={author} location={challenge.location} trailing={<StatusBadge status={challenge.status} challenge={challenge} />} />
      <View style={styles.block}>
        <Text style={styles.title}>Sind die Coins angekommen?</Text>
        <Text style={styles.secondary}>{day
            ? tAbout(author, '{firstName} hat am {day} die {bountyAmount} als bezahlt markiert. Sieh auf Deinem Konto oder bei PayPal nach.', { firstName: author.firstName, day, bountyAmount })
            : tAbout(author, '{firstName} hat die {bountyAmount} als bezahlt markiert. Sieh auf Deinem Konto oder bei PayPal nach.', { firstName: author.firstName, bountyAmount })}</Text>
      </View>
      <QuestionHint question="Was mache ich, wenn das Geld noch fehlt?" answer="Überweisungen brauchen bis zu 2 Werktage. Nur Geduld, my friend! Fehlt das Geld danach immer noch, melde Dich." />
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  block: { gap: space[8] },
  title: { ...text.title, color: color.text.primary },
  secondary: { ...text.body, color: color.text.secondary },
}));
