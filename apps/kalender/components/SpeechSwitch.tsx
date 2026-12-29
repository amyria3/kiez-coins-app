import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';

import { SwitchRow } from '@kiezcoins/ui/components/Form';
import { t } from '@kiezcoins/sprache/texts';
import { MODEL_SIZE, ON_TEXT, disableSpeech, speechOn, speechSupported } from '../lib/speech';

/**
 * Ruhiger Schalter unter Dein Konto (Maria, 2026-12-29): Einschalten führt auf die Seite „Sprechen“, die das Modell
 * lädt und gleich zuhört; Ausschalten löscht das Modell und gibt den Platz frei. Von hier aus fragt die App nie von
 * selbst. Im Browser gibt es den Schalter nicht (lib/speech.web.ts).
 */
export function SpeechSwitch() {
  const router = useRouter();
  const [on, setOn] = useState(false);
  // Nach der Seite „Sprechen“ wieder lesen, ob eingeschaltet wurde
  useFocusEffect(
    useCallback(() => {
      speechOn().then(setOn, () => setOn(false));
    }, []),
  );
  if (!speechSupported) return null;
  return (
    <SwitchRow
      label="Termine per Sprache ändern"
      description={on ? t(ON_TEXT, { size: MODEL_SIZE }) : t('Ausgeschaltet. Einschalten lädt das Sprachmodell ({size}).', { size: MODEL_SIZE })}
      value={on}
      onValueChange={(next) => {
        if (next) router.push('/sprechen');
        else disableSpeech().finally(() => setOn(false));
      }}
    />
  );
}
