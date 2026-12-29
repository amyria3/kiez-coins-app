import { Linking } from 'react-native';
import { useRouter } from 'expo-router';

import { MIN_PASSWORD, signInOrUpWithHandle } from '@kiezcoins/daten/lib/signIn';
import { supabase } from '@kiezcoins/daten/lib/supabase';
import { LegalLinks } from '@kiezcoins/ui/components/LegalLinks';
import { NoEmailSignIn } from '@kiezcoins/ui/components/NoEmailSignIn';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { DESKTOP_FLOW_WIDTH } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { wasOnboarded } from '../lib/onboarding';

/**
 * „Ich möchte meine E-Mail nicht teilen“ im Kalender (Blatt M): dasselbe Formular und dasselbe Konto wie in KiezCoins
 * (`NoEmailSignIn`). Danach wie nach dem Anmelden mit E-Mail weiter zu Schritt 2 „Kalender verbinden“.
 */
export default function OhneMail() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  return (
    <SubScreen title="Ohne E-Mail" subtitle="Schritt 1 von 2" navigation="back" onLeadingPress={goBack} column={DESKTOP_FLOW_WIDTH}>
      <NoEmailSignIn
        minPassword={MIN_PASSWORD}
        submit={signInOrUpWithHandle}
        onSignedIn={async () => {
          const { data } = await supabase.auth.getUser();
          const id = data.user?.id;
          router.replace(id && (await wasOnboarded(id)) ? '/' : '/verbinden');
        }}
        onBack={goBack}
      />
      <LegalLinks open={(doc) => Linking.openURL(`https://app.kiezcoins.de/legal/${doc}`)} />
    </SubScreen>
  );
}
