import { useState } from 'react';
import { Alert } from 'react-native';

import { Button } from '@kiezcoins/ui/components/Button';
import { Explanation } from '@kiezcoins/ui/components/Content';
import { TextField } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useAuth } from '../../data/auth';
import { MIN_PASSWORD } from '@kiezcoins/daten/lib/signIn';
import { useNudge } from '@kiezcoins/ui/components/Nudge';
import { t } from '@kiezcoins/sprache/texts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';


/**
 * Route `account/password` (Push aus „Zugangsdaten“): Passwort hinterlegen oder ändern.
 * Auch der Weg bei vergessenem Passwort: per Code anmelden, dann hier ein neues festlegen.
 */
export default function Password() {
  useLook();
  const goBack = useGoBack();
  const { setPassword, hasPassword } = useAuth();
  const [password, setValue] = useState('');
  const [repeat, setRepeat] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const mismatch = repeat.length > 0 && repeat !== password;
  const valid = password.length >= MIN_PASSWORD && repeat === password;
  const pwField = useNudge();
  const repeatField = useNudge();

  const save = async () => {
    setSaving(true);
    setError(undefined);
    const failure = await setPassword(password);
    setSaving(false);
    if (failure) {
      setError(failure);
      return;
    }
    Alert.alert('Passwort gespeichert', 'Ab jetzt meldest Du Dich mit E-Mail und Passwort oder per Code an.');
    goBack();
  };

  return (
    <SubScreen
      title={hasPassword ? 'Passwort ändern' : 'Passwort hinterlegen'}
      navigation="back"
      onLeadingPress={goBack}
      actions={<Button busy={saving} label={saving ? 'Wird gespeichert …' : 'Passwort speichern'} disabled={!valid || saving}
          whyDisabled={() =>
            saving
              ? undefined
              : password.length < MIN_PASSWORD
                ? pwField.nudge(t('Mindestens {MIN_PASSWORD} Zeichen.', { MIN_PASSWORD }))
                : repeatField.nudge('Wiederhole das Passwort genau so.')
          }
          onPress={save}
        />}
    >
      <Explanation
        question="Wie ändere ich mein Passwort?"
        answer={hasPassword
          ? 'Wähle ein neues Passwort. Das alte gilt danach nicht mehr.'
          : 'Lege ein Passwort fest, das nur Du kennst. Du kannst weiter auch den Code per Mail nutzen.'}
      />
      <TextField
        label="Neues Passwort" required
        nudge={pwField}
        helperText={t('Mindestens {MIN_PASSWORD} Zeichen.', { MIN_PASSWORD })}
        value={password}
        onChangeText={(v) => {
          setValue(v);
          setError(undefined);
        }}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        autoFocus
      />
      <TextField
        label="Passwort wiederholen" required
        nudge={repeatField}
        error={error ?? (mismatch ? 'Die Passwörter stimmen nicht überein.' : undefined)}
        value={repeat}
        onChangeText={(v) => {
          setRepeat(v);
          setError(undefined);
        }}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={() => valid && !saving && save()}
      />
    </SubScreen>
  );
}
