import { Redirect } from 'expo-router';

import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Einstieg `kiezcoinscalendar://sprechen` (Siri, Aktionstaste, Kontrollzentrum): Sprechen ist keine eigene Seite mehr,
 * sondern ein schwebendes Fenster über dem Tag (Maria Arkadieff, 2026-12-29: „wenn Sprechen auf einer getrennten Seite
 * stattfindet, dann macht es keinen Sinn“). Der Link öffnet den Tag, dort hört das Fenster sofort zu
 * (`components/SpeechDock.tsx`).
 */
export default function Sprechen() {
  useLook();
  return <Redirect href="/?sprechen=1" />;
}
