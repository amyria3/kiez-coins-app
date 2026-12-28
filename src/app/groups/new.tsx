import { useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { QuestionHint } from '@kiezcoins/ui/components/Content';
import { TextField } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { MAX_MEMBERS } from '../../data/groups';
import { turnOnGroups } from '../../data/features';
import { useStore } from '../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { useNudge } from '@kiezcoins/ui/components/Nudge';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/** Route `groups/new`: Gruppe gründen. Danach geht es direkt zur Gruppe mit Passcode und QR-Code. */
export default function NewGroup() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { groupApi, currentUserId } = useStore();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const nameField = useNudge();

  const create = async () => {
    setBusy(true);
    try {
      const id = await groupApi.create(name.trim());
      await turnOnGroups(currentUserId);
      router.replace(`/groups/${id}?neu=1`);
    } catch (error) {
      Alert.alert('Gruppe nicht gegründet', (error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SubScreen
      title="Gruppe gründen"
      navigation="back"
      onLeadingPress={goBack}
      actions={
        <Button busy={busy} label={busy ? 'Wird gegründet …' : 'Gruppe gründen'} onPress={create} disabled={busy || !name.trim()} whyDisabled={() => !busy && nameField.nudge('Gib Eurer Gruppe einen Namen.')} />
      }
    >
      <TextField
        label="Name der Gruppe" required
        nudge={nameField}
        helperText="Zum Beispiel „WG Kastanienallee“ oder „Familie Brandt“. Max. 40 Zeichen."
        value={name}
        onChangeText={setName}
        maxLength={40}
        autoFocus
      />
      <QuestionHint
        question="Wie kommen andere in meine Gruppe?"
        answer={t(
          'Mit einem Passcode oder einem Einladungslink. Beides erstellt die App für Dich. So können {anzahl} weitere Menschen Deiner Gruppe beitreten.',
          { anzahl: MAX_MEMBERS - 1 },
        )}
      />
    </SubScreen>
  );
}
