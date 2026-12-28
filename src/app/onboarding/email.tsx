import { useLocalSearchParams, useRouter } from 'expo-router';

import { Explanation } from '@kiezcoins/ui/components/Content';
import { LegalLinks } from '@kiezcoins/ui/components/LegalLinks';
import { EmailSignIn } from '@kiezcoins/ui/components/EmailSignIn';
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
 * Route `onboarding/email`. Figma: `onboarding/email`.
 * Das Anmelden selbst ist `EmailSignIn` (packages/ui), dasselbe wie im Kalender.
 * Danach: bekanntes Konto mit fertigem Onboarding direkt in den Feed, sonst weiter zu „Was möchtest Du tun?“.
 */
export default function Email() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { profile, dispatch } = useStore();
  const { signInOrUpWithPassword, sendCode, verifyCode } = useAuth();
  // `?konto=neu`: weiteres Konto auf diesem Gerät anmelden (Dein Konto › Konto hinzufügen, 2026-11-30). Das Feld
  // startet leer statt mit der Adresse des angemeldeten Kontos.
  const adding = useLocalSearchParams<{ konto?: string }>().konto === 'neu';

  const finish = async (address: string) => {
    dispatch({ type: 'updateProfile', patch: { email: address } });
    // Profil direkt aus der Datenbank lesen, nicht aus dem Store (der wird gerade erst befüllt).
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
    <SubScreen title={adding ? 'Konto hinzufügen' : 'Anmelden'} subtitle="Schritt 1 von 3" navigation="back" onLeadingPress={goBack}>
      <Explanation
        question="Wie melde ich mich an?"
        answer="Gib zuerst Deine E-Mail-Adresse ein. Danach versendet das System einen Code an Dich, und Du legst Dein Passwort fest."
      />
      <EmailSignIn
        ways={{ sendCode, verifyCode, signInOrUpWithPassword, minPassword: MIN_PASSWORD }}
        initialEmail={adding ? '' : profile.email}
        onSignedIn={finish}
        onNoEmail={() => router.push('/onboarding/no-email')}
      />
      <LegalLinks />
    </SubScreen>
  );
}
