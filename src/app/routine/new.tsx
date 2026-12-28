import { useLocalSearchParams, useRouter } from 'expo-router';

import { ReminderForm } from '../../components/routine/ReminderForm';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { capitalize } from '@kiezcoins/daten/data/reminders';
import { t } from '@kiezcoins/sprache/texts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `routine/new` (Daria, 2026-11-10): Erinnerung anlegen. Titel nach „Ich will …“, damit der Kater ihn in
 * seine Sätze einbauen kann. Ziel einmal an einem Tag (Daria, 2026-11-10: „heute bis …“, „morgen um …“,
 * „morgen von … bis …“), x-mal pro Woche oder an festen Tagen, optional mit Uhrzeit.
 * Das Formular selbst steht in `components/routine/ReminderForm.tsx`: Am Desktop schiebt es sich auch in die rechte
 * Spalte neben den Tag (Daria, 2026-11-30).
 */
/** Gehört zu „Me & Myself“: gelb wie die Routine (Daria, 2026-11-13) */
export default function NewReminderScreen() {
  useLook();
  // Theme Happy kommt zentral über die Route (RouteSpace)
  return <NewReminder />;
}

/** Seite mit Formular, auch zum Bearbeiten (`editId`) */
export function NewReminder({ editId, groupEditId }: { editId?: string; groupEditId?: string } = {}) {
  const goBack = useGoBack();
  const router = useRouter();
  // Kopie einer Karte (`von`), Tag aus dem Kalender (`tag`, Daria, 2026-11-14) oder Stapel (`stapel`, Daria, 2026-11-30)
  const { von, tag, stapel } = useLocalSearchParams<{ von?: string; tag?: string; stapel?: string }>();
  return (
    <ReminderForm
      editId={editId}
      groupEditId={groupEditId}
      copyOf={von}
      day={tag}
      stack={stapel}
      onSaved={() => router.back()}
      shell={({ fields, save, copyOfWant }) => (
        // Kopie (Daria, 2026-11-30): Der Titel sagt, wovon. Das Feld „Ich will …“ bleibt der Titel der Karte, der
        // Kater baut ihn in seine Sätze ein.
        <SubScreen title={groupEditId ? 'Eintrag bearbeiten' : editId ? 'Erinnerung bearbeiten' : copyOfWant ? t('Kopie von „{want}“', { want: capitalize(copyOfWant) }) : 'Neue Erinnerung'} navigation="close" onLeadingPress={goBack} actions={save}>
          {fields}
        </SubScreen>
      )}
    />
  );
}
