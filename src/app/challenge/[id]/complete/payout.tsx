import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@kiezcoins/ui/components/T';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { isSharedBounty, shareCentsOf } from '../../../../data/coins';

import { AuthorRow } from '../../../../components/AuthorRow';
import { Button } from '@kiezcoins/ui/components/Button';
import { Notice, QuestionHint } from '@kiezcoins/ui/components/Content';
import { RadioOption, SwitchRow, TextField } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { formatCents, formatEuro, isValidIban, isValidPaypal, maskIbanShort } from '../../../../data/format';
import { useChallenge, useCurrentUser, useStore } from '../../../../data/store';
import type { PayoutMethod } from '../../../../data/types';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import { t, tAbout } from '@kiezcoins/sprache/texts';
import { useNudge } from '@kiezcoins/ui/components/Nudge';
import { useLook } from '@kiezcoins/ui/theme/look';
import { feedHref } from '../../../../lib/feedLink';

/**
 * Route `challenge/[id]/complete/payout` (Modal, direkt nach „Erledigung senden“, nur mit Bounty).
 * Figma: `challenge/report/payout` (gespeicherte Daten) und `--empty` (ohne gespeicherte Daten).
 * Pflichtschritt: ohne Methode keine Freigabe. Speichert eine Freigabe (`payout_share`) für diese Challenge.
 * `nur=1`: aus der Detailansicht, ohne Erledigt-Melden, z. B. für weitere Teilnehmende (Daria, 28.10.2026).
 * Danach geht es zurück statt zur Erfolgsseite.
 */
export default function PayoutShareScreen() {
  useLook();
  const { id, nur: only } = useLocalSearchParams<{ id: string; nur?: string }>();
  const router = useRouter();
  const goBack = useGoBack();
  const onlyShare = only === '1';
  const { dispatch } = useStore();
  const me = useCurrentUser();
  const { challenge, author } = useChallenge(id);
  const saved = me.payout;
  const [method, setMethod] = useState<PayoutMethod>(saved?.iban ? 'iban' : 'paypal');
  const [accountHolder, setAccountHolder] = useState('');
  const [iban, setIban] = useState('');
  const [paypal, setPaypal] = useState('');
  const [saveToAccount, setSaveToAccount] = useState(true);

  // Vor dem frühen return, da Hooks in jedem Durchlauf in derselben Reihenfolge laufen müssen
  const ibanField = useNudge();

  if (!challenge || !author || !challenge.bountyAmount) return null;
  const name = author.firstName;
  // Mehrere Personen: Dein Anteil (geschätzt, bis die Erstellerin bestätigt)
  const shared = isSharedBounty(challenge);
  const amount = shared ? formatCents(shareCentsOf(challenge, me.id)) : formatEuro(challenge.bountyAmount);

  const ibanOk = isValidIban(iban) && accountHolder.trim().length > 0;
  const paypalOk = isValidPaypal(paypal);
  const canShare = saved ? true : ibanOk || paypalOk;

  const share = () => {
    if (saved) {
      dispatch({ type: 'sharePayout', id: challenge.id, share: { method, payout: saved } });
    } else {
      const payout = {
        accountHolder: accountHolder.trim(),
        iban: ibanOk ? iban.trim() : '',
        paypal: paypalOk ? paypal.trim() : undefined,
      };
      if (saveToAccount) dispatch({ type: 'savePayout', payout });
      dispatch({ type: 'sharePayout', id: challenge.id, share: { method: ibanOk ? 'iban' : 'paypal', payout } });
    }
    if (onlyShare) goBack();
    else router.replace(`/challenge/${challenge.id}/complete/success`);
  };

  return (
    <SubScreen
      title="Zahlungsdaten freigeben"
      navigation="close"
      onLeadingPress={() => (onlyShare ? goBack() : router.dismissTo(feedHref()))}
      actions={<Button label={t('Für {name} freigeben', { name })} onPress={share} disabled={!canShare}
          whyDisabled={() => ibanField.nudge('Gib Deine IBAN mit Kontoinhaber:in oder Deine PayPal-Adresse an.')}
        />}
    >
      <Notice
        message={`${
          onlyShare
            ? tAbout(author, 'Wohin soll {name} Dir Deinen Anteil von {betrag} senden?', { name, betrag: amount })
            : shared
              ? tAbout(author, 'Gemeldet! Wohin soll {name} Dir Deinen Anteil von {betrag} senden?', { name, betrag: amount })
              : tAbout(author, 'Gemeldet! Wohin soll {name} Dir die {betrag} senden?', { name, betrag: amount })
        }${saved ? '' : ` ${t('Gib mindestens Deine IBAN oder PayPal an.')}`}`}
      />
      <View style={styles.group}>
        <Text style={styles.label}>Zahlt Dir die Coins</Text>
        <AuthorRow user={author} location={challenge.location} />
      </View>
      {saved ? (
        <>
          <View style={styles.group}>
            {saved.iban ? (
              <RadioOption
                label={`IBAN · ${maskIbanShort(saved.iban)}`}
                selected={method === 'iban'}
                onPress={() => setMethod('iban')}
              />
            ) : null}
            {saved.paypal ? (
              <RadioOption
                label={`PayPal · ${saved.paypal}`}
                selected={method === 'paypal'}
                onPress={() => setMethod('paypal')}
              />
            ) : null}
          </View>
          <Button label="Zahlungsdaten bearbeiten" variant="secondary" onPress={() => router.push('/account/payout')} />
          <QuestionHint
            question="Warum brauche ich Zahlungsdaten?"
            answer={
              author.group
                ? t('Ohne Zahlungsdaten kann {name} nicht zahlen. {name} sieht Deine Daten erst, wenn Du die Challenge erledigt hast und sie sie bestätigt hat. Alles beruht auf Vertrauen.', { name })
                : // Pronomen nach dem Geschlecht der Person (Daria, 24.10.2026), unbestimmt mit Namen
                  tAbout(author, 'Ohne Zahlungsdaten kann {name} nicht zahlen. {name} sieht Deine Daten erst, wenn Du die Challenge erledigt hast und {name} sie bestätigt hat. Alles beruht auf Vertrauen.', { name })
            }
          />
        </>
      ) : (
        <>
          <TextField
            label="Kontoinhaber:in"
            helperText="So wie bei Deiner Bank hinterlegt."
            value={accountHolder}
            onChangeText={setAccountHolder}
            autoComplete="name"
          />
          <TextField
            label="IBAN"
        nudge={ibanField}
            helperText="IBAN oder PayPal, mindestens eins von beiden."
            error={iban.trim() && !isValidIban(iban) ? 'Diese IBAN stimmt nicht. Bitte prüfe sie noch einmal.' : undefined}
            value={iban}
            onChangeText={setIban}
            autoCapitalize="characters"
            autoCorrect={false}
          />
          <TextField
            label="PayPal"
            helperText="E-Mail-Adresse oder paypal.me-Link."
            value={paypal}
            onChangeText={setPaypal}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />
          <SwitchRow
            label="In meinem Konto speichern"
            description="So musst Du sie beim nächsten Mal nicht neu eingeben."
            value={saveToAccount}
            onValueChange={setSaveToAccount}
          />
          <QuestionHint
            question="Warum brauche ich Zahlungsdaten?"
            answer={tAbout(author, 'Ohne Zahlungsdaten kann {name} nicht zahlen, deshalb ist eine Methode Pflicht. {name} sieht sie erst nach der Bestätigung und nur für diese Challenge. Alles beruht auf Vertrauen.', { name })}
          />
        </>
      )}
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  group: { gap: space[8] },
  label: { ...text.caption, color: color.text.secondary },
}));
