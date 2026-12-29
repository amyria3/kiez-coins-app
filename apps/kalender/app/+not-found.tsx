import { Linking } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { NotFound } from '@kiezcoins/ui/components/NotFound';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Adresse ohne Seite im Kalender (Daria, 2026-12-29, /kalender/feed). Die Seite nennt die Adresse, sagt, welche Seiten
 * der Kalender hat und dass Feed, Gruppen und Posts zu KiezCoins gehören. Wege: „Zu Heute“ und KiezCoins öffnen.
 */
export default function KalenderNotFound() {
  useLook();
  return (
    <NotFound
      answer={(address) => t('Unter der Adresse „{adresse}“ gibt es im Kalender keine Seite.', { adresse: address })}
      reasons={[
        t('Der Kalender hat die Seiten „Heute“, „Neuer Termin“ und „Dein Konto“. Feed, Gruppen und Posts gibt es nur in KiezCoins.'),
        t('Meist ist ein Link veraltet oder unvollständig. Führte ein Knopf im Kalender hierher, liegt der Fehler bei uns.'),
      ]}
      home={{ path: '/', label: t('Zu Heute'), backLabel: t('Zurück zu Heute') }}
      secondary={{ label: t('KiezCoins öffnen'), onPress: () => Linking.openURL('https://app.kiezcoins.de/') }}
    />
  );
}
