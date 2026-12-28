import { Redirect, useLocalSearchParams, type Href } from 'expo-router';

import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Einstieg des Vorführmodus (src/lib/presentation.ts): kiezcoins.de/betriebe bettet /vorfuehrung?ziel=<pfad> ein.
 * Leitet auf den Pfad in der App weiter; nur Pfade der App selbst, keine fremden Adressen.
 */
export default function Presentation() {
  useLook();
  const { ziel } = useLocalSearchParams<{ ziel?: string }>();
  const target = typeof ziel === 'string' && ziel.startsWith('/') && !ziel.startsWith('//') ? ziel : '/schaufenster';
  return <Redirect href={target as Href} />;
}
