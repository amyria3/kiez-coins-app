import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { space, themed } from '../theme/tokens';
import { Button } from './Button';
import { Explanation } from './Content';
import { TextField } from './Form';
import { useNudge } from './Nudge';

const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export type NoEmailResult = { error: string | null; created?: boolean; copySent?: boolean };

/**
 * Anmelden ohne E-Mail (Daria, 27.10.2026): Deckname, Passwort und freiwillig eine Kopie an eine Adresse, die nicht
 * gespeichert wird. Dasselbe Formular in KiezCoins (`onboarding/no-email`) und im Kalender (`/ohne-mail`, Blatt M).
 * Anmelden oder Anlegen macht die App (`signInOrUpWithHandle` in `@kiezcoins/daten/lib/signIn`), danach `onSignedIn`.
 */
export function NoEmailSignIn({
  minPassword,
  submit,
  onSignedIn,
  onBack,
}: {
  minPassword: number;
  submit: (handle: string, password: string, copyTo: string) => Promise<NoEmailResult>;
  onSignedIn: (handle: string) => void | Promise<void>;
  onBack: () => void;
}) {
  const [handle, setHandle] = useState('');
  const [password, setPassword] = useState('');
  const [copyTo, setCopyTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [copyError, setCopyError] = useState<string>();
  const pwField = useNudge();

  const valid = handle.trim().length > 0 && password.length > 0;

  const send = async () => {
    if (copyTo.trim() && !isEmail(copyTo)) {
      setCopyError('Diese E-Mail-Adresse ist ungültig. Bitte prüfe sie.');
      return;
    }
    setBusy(true);
    setError(undefined);
    const result = await submit(handle, password, copyTo);
    if (result.error) {
      setBusy(false);
      setError(result.error);
      return;
    }
    if (result.created && copyTo.trim() && !result.copySent) {
      Alert.alert('Keine Kopie gesendet', 'Die Mail wurde nicht gesendet. Notiere Dir Deckname und Passwort bitte selbst.');
    }
    await onSignedIn(handle.trim());
    setBusy(false);
  };

  return (
    <>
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
          helperText={t('Neu hier? Dann legst Du es jetzt fest, mindestens {MIN_PASSWORD} Zeichen.', { MIN_PASSWORD: minPassword })}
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
          onSubmitEditing={() => valid && !busy && send()}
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
          onSubmitEditing={() => valid && !busy && send()}
        />
        <Button
          busy={busy}
          label={busy ? 'Wird geprüft …' : 'Weiter'}
          onPress={send}
          disabled={!valid || busy}
          whyDisabled={() => !busy && pwField.nudge('Gib Deckname und Passwort ein.')}
        />
        <Button label="Doch mit E-Mail" variant="ghost" onPress={onBack} disabled={busy} />
      </View>
    </>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    fields: { gap: space[8] },
  }),
);
