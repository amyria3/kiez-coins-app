import { useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { ResultScreen } from '../../../components/Screen';
import { formatDateLong } from '../../../data/format';
import { useAuth } from '../../../data/auth';
import { useStore } from '../../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { useLook } from '@kiezcoins/ui/theme/look';

/** Route `account/pause/success`. Figma: `account/pause/success`. */
export default function PauseSuccess() {
  useLook();
  const router = useRouter();
  const { profile } = useStore();
  const { signOut } = useAuth();
  const until = profile.pausedUntil ? formatDateLong(profile.pausedUntil) : '';
  return (
    <ResultScreen
      title="Gute Erholung!"
      message={t('Dein Konto ruht bis zum {until}. Melde Dich einfach an, wenn Du früher zurück willst.', { until })}
      actions={
        <Button
          label="Zum Start"
          onPress={async () => {
            // Weiteres Konto auf dem Gerät: Die App wechselt dorthin (2026-11-30)
            const switched = await signOut();
            router.dismissAll();
            router.replace(switched ? '/feed' : '/onboarding/welcome');
          }}
        />
      }
    />
  );
}
