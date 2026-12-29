import { Linking } from 'react-native';
import { useRouter } from 'expo-router';

import { t } from '@kiezcoins/sprache/texts';
import { NotFound, linked } from '@kiezcoins/ui/components/NotFound';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Adresse ohne Seite im Kalender (Daria, 2026-12-29, /kalender/feed). Die Seite nennt die Adresse, sagt, welche Seiten
 * der Kalender hat (zum Antippen) und dass Feed, Gruppen und Posts zu KiezCoins gehören. Wege: „Zu Heute“ und KiezCoins öffnen.
 */
export default function KalenderNotFound() {
  useLook();
  const router = useRouter();
  const openKiezCoins = () => Linking.openURL('https://app.kiezcoins.de/network/');
  return (
    <NotFound
      answer={(address) => t('Unter der Adresse „{adresse}“ gibt es im Kalender keine Seite.', { adresse: address })}
      reasons={[
        // Jede genannte Seite führt dorthin (Daria, 2026-12-29, Kommentar „links“ am Foto)
        linked(t('Der Kalender hat die Seiten „{heute}“, „{neu}“ und „{konto}“. Feed, Gruppen und Posts gibt es nur in {kiezcoins}.'), {
          heute: { label: t('Heute'), onPress: () => router.replace('/') },
          neu: { label: t('Neuer Termin'), onPress: () => router.replace('/neu') },
          konto: { label: t('Dein Konto'), onPress: () => router.replace('/konto') },
          kiezcoins: { label: 'KiezCoins', onPress: openKiezCoins },
        }),
        t('Meist ist ein Link veraltet oder unvollständig. Führte ein Knopf im Kalender hierher, liegt der Fehler bei uns.'),
      ]}
      home={{ path: '/', label: t('Zu Heute'), backLabel: t('Zurück zu Heute') }}
      secondary={{ label: t('KiezCoins öffnen'), onPress: openKiezCoins }}
    />
  );
}
