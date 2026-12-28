import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { Explanation } from '@kiezcoins/ui/components/Content';
import { TextField } from '@kiezcoins/ui/components/Form';
import { LegalLinks } from '@kiezcoins/ui/components/LegalLinks';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useAuth } from '../../data/auth';
import { MIN_PASSWORD } from '@kiezcoins/daten/lib/signIn';
import { loadOwnProfile } from '../../data/remote';
import { useStore } from '../../data/store';
import { supabase } from '@kiezcoins/daten/lib/supabase';
import { themed, space } from '@kiezcoins/ui/theme/tokens';
import { useNudge } from '@kiezcoins/ui/components/Nudge';
import { t } from '@kiezcoins/sprache/texts';
import { homeAfterOnboarding } from '../../data/pendingInvite';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/**
 * Route `onboarding/no-email`, erreichbar über „Ich möchte meine E-Mail nicht teilen“ (Daria, 27.10.2026).
 * Anmelden mit Deckname und Passwort. Gibt es zum Decknamen kein Konto ohne E-Mail, legt die App eins an.
 * Wer möchte, bekommt Deckname und Passwort einmal per Mail; die Adresse wird nicht gespeichert.
 * Danach: bekanntes Konto mit fertigem Onboarding in den Feed, sonst weiter zu „Was möchtest Du tun?“.
 */
export default function NoEmail() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { dispatch } = useStore();
  const { signInOrUpWithHandle } = useAuth();
  const [handle, setHandle] = useState('');
  const [password, setPassword] = useState('');
  const [copyTo, setCopyTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [copyError, setCopyError] = useState<string>();
  const pwField = useNudge();

  const valid = handle.trim().length > 0 && password.length > 0;

  const submit = async () => {
    if (copyTo.trim() && !isEmail(copyTo)) {
      setCopyError('Diese E-Mail-Adresse ist ungültig. Bitte prüfe sie.');
      return;
    }
    setBusy(true);
    setError(undefined);
    const result = await signInOrUpWithHandle(handle, password, copyTo);
    if (result.error) {
      setBusy(false);
      setError(result.error);
      return;
    }
    if (result.created && copyTo.trim() && !result.copySent) {
      Alert.alert('Keine Kopie gesendet', 'Die Mail wurde nicht gesendet. Notiere Dir Deckname und Passwort bitte selbst.');
    }
    dispatch({ type: 'updateProfile', patch: { handle: handle.trim(), email: '' } });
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

  return (
    <SubScreen title="Ohne E-Mail" subtitle="Schritt 1 von 3" navigation="back" onLeadingPress={goBack}>
      <Explanation
        question="Brauche ich eine E-Mail?"
        answer="Es geht auch ohne. Deine E-Mail ist nur nötig, damit das System Dir Bestätigungscodes senden kann und Du ein vergessenes Passwort wiederherstellen kannst. Merke Dir Deckname und Passwort deshalb gut."
      />
      <View style={styles.fields}>
        <TextField
          label="Deckname"
          required
          helperText="Öffentlich sichtbar. Damit meldest Du Dich an."
          value={handle}
          onChangeText={(v) => {
            setHandle(v);
            setError(undefined);
          }}
          maxLength={30}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          autoFocus
        />
        <TextField
          label="Passwort"
          required
          nudge={pwField}
          helperText={t('Neu hier? Dann legst Du es jetzt fest, mindestens {MIN_PASSWORD} Zeichen.', { MIN_PASSWORD })}
          error={error}
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            setError(undefined);
          }}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          onSubmitEditing={() => valid && !busy && submit()}
        />
        <TextField
          label="Kopie an E-Mail"
          helperText="Freiwillig. Wir senden Dir Deckname und Passwort einmal zu und speichern die Adresse nicht."
          error={copyError}
          value={copyTo}
          onChangeText={(v) => {
            setCopyTo(v);
            setCopyError(undefined);
          }}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          onSubmitEditing={() => valid && !busy && submit()}
        />
        <Button
          busy={busy}
          label={busy ? 'Wird geprüft …' : 'Weiter'}
          onPress={submit}
          disabled={!valid || busy}
          whyDisabled={() => !busy && pwField.nudge('Gib Deckname und Passwort ein.')}
        />
        <Button label="Doch mit E-Mail" variant="ghost" onPress={goBack} disabled={busy} />
      </View>
      <LegalLinks />
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  fields: { gap: space[8] },
}));
