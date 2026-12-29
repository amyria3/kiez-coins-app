import { useRouter } from 'expo-router';

import { t } from '@kiezcoins/sprache/texts';
import { NotFound, linked } from '@kiezcoins/ui/components/NotFound';
import { useLook } from '@kiezcoins/ui/theme/look';
import { feedHref } from '../lib/feedLink';

/**
 * Adresse ohne Seite in KiezCoins (Daria, 2026-12-29: „fehlerseite in kiezCoins auch so“): dieselbe Seite wie im
 * Kalender statt „Unmatched Route“ von Expo Router, mit den Bereichen der Seitenleiste zum Antippen. Auch `_sitemap`
 * zeigt sie allen außer Moderatorinnen.
 */
export default function KiezCoinsNotFound() {
  useLook();
  const router = useRouter();
  const go = (href: ReturnType<typeof feedHref> | string) => () => router.replace(href as never);
  return (
    <NotFound
      answer={(address) => t('Unter der Adresse „{adresse}“ gibt es in KiezCoins keine Seite.', { adresse: address })}
      reasons={[
        linked(t('KiezCoins hat die Bereiche „{feed}“, „{routine}“, „{gruppen}“, „{chats}“ und „{konto}“.'), {
          feed: { label: t('Feed'), onPress: go(feedHref()) },
          routine: { label: t('Routine'), onPress: go(feedHref({ reiter: 'routine' })) },
          gruppen: { label: t('Deine Gruppen'), onPress: go('/groups') },
          chats: { label: t('Chats & Freund:innen'), onPress: go('/chat') },
          konto: { label: t('Dein Konto'), onPress: go('/account') },
        }),
        t('Meist ist ein Link veraltet oder unvollständig. Führte ein Knopf in KiezCoins hierher, liegt der Fehler bei uns.'),
      ]}
      home={{ path: '/feed', label: t('Zum Feed'), backLabel: t('Zurück zum Feed') }}
    />
  );
}
