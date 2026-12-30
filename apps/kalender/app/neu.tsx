import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { capitalize } from '@kiezcoins/daten/data/reminderDates';
import { t } from '@kiezcoins/sprache/texts';
import { ReminderForm } from '@kiezcoins/routine/ReminderForm';
import { suggestForForm } from '../lib/formSuggest';
import { useDurationEstimate } from '../lib/durationClaude';
import { EDIT_TITLE } from '../components/EntryAside';
import { takeMessageDraft } from '../lib/messageDraft';
import { showDayAfterSave } from '../lib/dayAfterSave';
import { DETOX_SHOWN, detoxDays, openDetox } from '../lib/detoxLink';
import { Button } from '@kiezcoins/ui/components/Button';
import { ChatReply, Notice } from '@kiezcoins/ui/components/Content';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useSession } from '@kiezcoins/daten/lib/session';
import { AskStart } from '../components/AskStart';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { DESKTOP_CONTENT_WIDTH } from '@kiezcoins/ui/theme/layout';

/** Termin anlegen, kopieren (`?von=`, Menü an der Zeile) oder bearbeiten: das Formular aus KiezCoins (`@kiezcoins/routine`), unverändert, am Desktop so breit wie dort */
export default function NewEntry() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  // `stapel`: aus dem Menü eines Stapels, die neue Aufgabe liegt gleich darauf
  // `aus=nachricht`: Vorlage aus einer Nachricht (Seite „Aus einer Nachricht“, wenn sie keinen Termin fand)
  // `art`: aus dem Knopf unten in Habits und Stats („habit“) oder Stapel („aufgabe“), damit das Formular so heißt wie der
  // Knopf (Prüfung 2026-12-30: „Neues Habit“ öffnete „Neuer Termin“ mit „Einmal“)
  const { id, gruppe, tag, von, stapel, einplanen, aus, art } = useLocalSearchParams<{ id?: string; gruppe?: string; tag?: string; von?: string; stapel?: string; einplanen?: string; aus?: string; art?: string }>();
  const habit = !id && !gruppe && !von && art === 'habit';
  const task = !id && !gruppe && !von && art === 'aufgabe';
  // Dauer mit Claude schätzen: nur, wenn unter „Passende Zeiten“ eingeschaltet, sonst geht nichts weg
  const estimateDuration = useDurationEstimate();
  const [prefill] = useState(() => {
    const d = aus === 'nachricht' ? takeMessageDraft() : undefined;
    return d ? { ...d, description: d.description ?? d.text } : undefined;
  });
  const { session } = useSession();
  return (
    <>
      <ReminderForm
        withTravel
        suggestTime={suggestForForm}
        editId={id}
        groupEditId={gruppe}
        copyOf={von}
        day={tag}
        prefill={prefill}
        stack={stapel}
        habit={habit}
        estimateDuration={estimateDuration}
        // Bei „von … bis“: dieselbe Zeit in Digital Detox sperren (Maria Arkadieff, 2026-12-28, nur iPhone)
        belowTimes={
          DETOX_SHOWN
            ? ({ want, from, until, days }) => (
                <Button variant="secondary" label="In dieser Zeit Apps sperren" onPress={() => openDetox({ art: 'times', name: want, von: from, bis: until, tage: detoxDays(days) })} />
              )
            : undefined
        }
        onSaved={(day) => {
          // Zurück in den Tag, der den neuen Eintrag zeigt (Koordinator, 2026-12-30)
          showDayAfterSave(day);
          if (router.canGoBack()) router.back();
          else router.replace('/');
        }}
        shell={({ fields, save, copyOfWant, entryKind }) => (
          <SubScreen title={gruppe ? 'Eintrag bearbeiten' : id && einplanen ? 'Aufgabe einplanen' : id ? (entryKind ? EDIT_TITLE[entryKind] : '') : copyOfWant ? t('Kopie von „{want}“', { want: capitalize(copyOfWant) }) : stapel || task ? 'Neue Aufgabe' : habit ? 'Neues Habit' : 'Neuer Termin'} navigation="close" onLeadingPress={goBack} actions={save} column={DESKTOP_CONTENT_WIDTH}>
            {/* Nur bei einem ganz neuen Termin: der andere Weg dorthin, aus einer Nachricht (2026-12-29). Als eigene Antwort zum Antippen wie „Wofür ist die Beschreibung?“ im selben Formular */}
            {!id && !gruppe && !von && !stapel && !prefill && !habit && !task ? <ChatReply label="Aus einer Nachricht übernehmen" sent={false} onPress={() => router.replace('/aus-nachricht')} /> : null}
            {/* Aus einer Nachricht ohne erkannten Termin (mit Uhrzeit: ohne Tag): Das Formular sagt es oben, die Nachricht steht in der Beschreibung */}
            {prefill?.nothingFound ? <Notice message={prefill.atTime ? t('Das System konnte in diesem Text keinen Tag erkennen.') : t('Das System konnte in diesem Text keinen Termin erkennen.')} /> : null}
            {fields}
          </SubScreen>
        )}
      />
      {/* Krabbe fragt einmal nach dem Startpunkt der Wegzeit (AskStart) */}
      {session ? <AskStart userId={session.user.id} /> : null}
    </>
  );
}
