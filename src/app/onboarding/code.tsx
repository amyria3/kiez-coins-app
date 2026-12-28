import { useState } from 'react';
import { Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { Explanation } from '@kiezcoins/ui/components/Content';
import { TextField } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useAuth } from '../../data/auth';
import { loadOwnProfile } from '../../data/remote';
import { supabase } from '@kiezcoins/daten/lib/supabase';
import { useStore } from '../../data/store';
import { useNudge } from '@kiezcoins/ui/components/Nudge';
import { t } from '@kiezcoins/sprache/texts';
import { homeAfterOnboarding } from '../../data/pendingInvite';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/** Supabase verschickt je nach Projekteinstellung 6 bis 8 Ziffern (Standard: 6). */
const MIN_DIGITS = 6;
const MAX_DIGITS = 8;

/**
 * Route `onboarding/code`. Figma: `onboarding/code`. Prüft den E-Mail-Code bei Supabase Auth.
 * Danach: bekanntes Konto mit fertigem Onboarding direkt in den Feed, sonst weiter zu „Was möchtest Du tun?“.
 */
export default function Code() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { existing } = useLocalSearchParams<{ existing?: string }>();
  const { profile } = useStore();
  const { sendCode, verifyCode } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const codeField = useNudge();
  const digits = code.replace(/\D/g, '');

  const confirm = async () => {
    setBusy(true);
    setError(undefined);
    const failure = await verifyCode(profile.email, digits);
    if (failure) {
      setBusy(false);
      setError(failure);
      return;
    }
    // Profil direkt aus der Datenbank lesen, nicht aus dem Store (der wird gerade erst befüllt).
    const { data } = await supabase.auth.getUser();
    const stored = data.user ? await loadOwnProfile(data.user.id).catch(() => null) : null;
    setBusy(false);
    if (stored?.onboarded) {
      const target = await homeAfterOnboarding();
      router.dismissAll();
      router.replace(target);
      return;
    }
    router.push('/onboarding/features');
  };

  const resend = async () => {
    const failure = await sendCode(profile.email, !existing);
    if (failure) setError(failure);
    else Alert.alert('Code neu gesendet', t('Sieh in Deinem Postfach nach: {email}', { email: profile.email }));
  };

  return (
    <SubScreen
      title="Anmelden"
      subtitle="Schritt 1 von 3"
      navigation="back"
      onLeadingPress={goBack}
      actions={
        <>
          <Button busy={busy}
            label={busy ? 'Wird geprüft …' : 'Bestätigen'}
            onPress={confirm}
            disabled={digits.length < MIN_DIGITS || busy}
            whyDisabled={() => !busy && codeField.nudge(t('Der Code hat {MIN_DIGITS} Ziffern.', { MIN_DIGITS }))}
          />
          <Button label="Neuen Code senden" variant="secondary" onPress={resend} disabled={busy} />
        </>
      }
    >
      <Explanation
        question="Wo finde ich den Code?"
        answer="Der Code ist unterwegs. Sieh in Deinem Postfach nach."
      />
      <TextField
        label="Code aus der E-Mail" required
        nudge={codeField}
        helperText={t('Gesendet an {email}. Gilt 5 Minuten.', { email: profile.email })}
        error={error}
        value={digits.length === 6 ? `${digits.slice(0, 3)} ${digits.slice(3)}` : digits}
        onChangeText={(v) => {
          setCode(v.replace(/\D/g, '').slice(0, MAX_DIGITS));
          setError(undefined);
        }}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        autoFocus
        onSubmitEditing={() => digits.length >= MIN_DIGITS && !busy && confirm()}
      />
    </SubScreen>
  );
}
