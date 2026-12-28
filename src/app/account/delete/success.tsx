import { useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { ResultScreen } from '../../../components/Screen';
import { salutation } from '../../../data/format';
import { useAuth } from '../../../data/auth';
import { useStore } from '../../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { useLook } from '@kiezcoins/ui/theme/look';

/** Route `account/delete/success`. Figma: `account/delete/success`. */
export default function DeleteSuccess() {
  useLook();
  const router = useRouter();
  const { profile, dispatch } = useStore();
  const { signOut } = useAuth();
  return (
    <ResultScreen
      title="Konto gelöscht"
      message={t('Mach’s gut, {anrede}. Wenn Du zurückkommst, heuerst Du einfach neu an.', { anrede: salutation(profile) })}
      actions={
        <Button
          label="Zum Start"
          onPress={async () => {
            dispatch({ type: 'deleteAccount' });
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
