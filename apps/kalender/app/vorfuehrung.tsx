import { Redirect, useLocalSearchParams, type Href } from 'expo-router';

import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Einstieg der Vorführung (packages/daten/lib/presentationKalender.ts): kiezcoins.de/de/kalender-app bettet
 * /kalender/vorfuehrung?ziel=<pfad> ins Telefon ein. Leitet auf den Pfad im Kalender weiter, sonst auf „Heute“; nur
 * Pfade der App selbst, keine fremden Adressen.
 */
export default function Presentation() {
  useLook();
  const { ziel } = useLocalSearchParams<{ ziel?: string }>();
  const target = typeof ziel === 'string' && ziel.startsWith('/') && !ziel.startsWith('//') ? ziel : '/';
  return <Redirect href={target as Href} />;
}
