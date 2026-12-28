import { useLocalSearchParams, useRouter } from 'expo-router';

import { ReminderForm } from '@kiezcoins/routine/ReminderForm';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/** Termin anlegen oder bearbeiten: das Formular aus KiezCoins (`@kiezcoins/routine`), unverändert */
export default function NewEntry() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { id, gruppe, tag } = useLocalSearchParams<{ id?: string; gruppe?: string; tag?: string }>();
  return (
    <ReminderForm
      editId={id}
      groupEditId={gruppe}
      day={tag}
      onSaved={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      shell={({ fields, save }) => (
        <SubScreen title={gruppe ? 'Eintrag bearbeiten' : id ? 'Termin bearbeiten' : 'Neuer Termin'} navigation="close" onLeadingPress={goBack} actions={save}>
          {fields}
        </SubScreen>
      )}
    />
  );
}
