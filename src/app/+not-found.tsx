import { t } from '@kiezcoins/sprache/texts';
import { NotFound } from '@kiezcoins/ui/components/NotFound';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Adresse ohne Seite in KiezCoins (Daria, 2026-12-29): dieselbe Seite wie im Kalender statt „Unmatched Route“ von
 * Expo Router. Auch `_sitemap` zeigt sie allen außer Moderatorinnen.
 */
export default function KiezCoinsNotFound() {
  useLook();
  return (
    <NotFound
      answer={(address) => t('Unter der Adresse „{adresse}“ gibt es in KiezCoins keine Seite.', { adresse: address })}
      reasons={[t('Meist ist ein Link veraltet oder unvollständig. Führte ein Knopf in KiezCoins hierher, liegt der Fehler bei uns.')]}
      home={{ path: '/feed', label: t('Zum Feed'), backLabel: t('Zurück zum Feed') }}
    />
  );
}
