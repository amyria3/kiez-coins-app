import { useLocalSearchParams, useRouter } from 'expo-router';

import { capitalize } from '@kiezcoins/daten/data/reminderDates';
import { t } from '@kiezcoins/sprache/texts';
import { ReminderForm } from '@kiezcoins/routine/ReminderForm';
import { suggestForForm } from '../lib/formSuggest';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { DESKTOP_CONTENT_WIDTH } from '@kiezcoins/ui/theme/layout';

/** Termin anlegen, kopieren (`?von=`, Menü an der Zeile) oder bearbeiten: das Formular aus KiezCoins (`@kiezcoins/routine`), unverändert, am Desktop so breit wie dort */
export default function NewEntry() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  // `stapel`: aus dem Menü eines Stapels, die neue Aufgabe liegt gleich darauf
  const { id, gruppe, tag, von, stapel, einplanen } = useLocalSearchParams<{ id?: string; gruppe?: string; tag?: string; von?: string; stapel?: string; einplanen?: string }>();
  return (
    <ReminderForm
      withTravel
      suggestTime={suggestForForm}
      editId={id}
      groupEditId={gruppe}
      copyOf={von}
      day={tag}
      stack={stapel}
      onSaved={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      shell={({ fields, save, copyOfWant }) => (
        <SubScreen title={gruppe ? 'Eintrag bearbeiten' : id && einplanen ? 'Aufgabe einplanen' : id ? 'Termin bearbeiten' : copyOfWant ? t('Kopie von „{want}“', { want: capitalize(copyOfWant) }) : stapel ? 'Neue Aufgabe' : 'Neuer Termin'} navigation="close" onLeadingPress={goBack} actions={save} column={DESKTOP_CONTENT_WIDTH}>
          {fields}
        </SubScreen>
      )}
    />
  );
}
