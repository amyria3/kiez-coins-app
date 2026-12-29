import { useRouter } from 'expo-router';

import { LegalLinks } from '@kiezcoins/ui/components/LegalLinks';
import { NoEmailSignIn } from '@kiezcoins/ui/components/NoEmailSignIn';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useAuth } from '../../data/auth';
import { MIN_PASSWORD } from '@kiezcoins/daten/lib/signIn';
import { loadOwnProfile } from '../../data/remote';
import { useStore } from '../../data/store';
import { supabase } from '@kiezcoins/daten/lib/supabase';
import { homeAfterOnboarding } from '../../data/pendingInvite';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `onboarding/no-email`, erreichbar über „Ich möchte meine E-Mail nicht teilen“ (Daria, 27.10.2026).
 * Anmelden mit Deckname und Passwort (`NoEmailSignIn`, dasselbe Formular wie im Kalender). Gibt es zum Decknamen kein
 * Konto ohne E-Mail, legt die App eins an. Danach: bekanntes Konto mit fertigem Onboarding in den Feed, sonst weiter
 * zu „Was möchtest Du tun?“.
 */
export default function NoEmail() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { dispatch } = useStore();
  const { signInOrUpWithHandle } = useAuth();

  const signedIn = async (handle: string) => {
    dispatch({ type: 'updateProfile', patch: { handle, email: '' } });
    const { data } = await supabase.auth.getUser();
    const stored = data.user ? await loadOwnProfile(data.user.id).catch(() => null) : null;
    if (stored?.onboarded) {
      const target = await homeAfterOnboarding();
      router.dismissAll();
      router.replace(target);
      return;
    }
    router.push('/onboarding/features');
  };

  return (
    <SubScreen title="Ohne E-Mail" subtitle="Schritt 1 von 3" navigation="back" onLeadingPress={goBack}>
      <NoEmailSignIn minPassword={MIN_PASSWORD} submit={signInOrUpWithHandle} onSignedIn={signedIn} onBack={goBack} />
      <LegalLinks />
    </SubScreen>
  );
}
