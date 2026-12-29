import { Linking } from 'react-native';
import { useRouter } from 'expo-router';

import { supabase } from '@kiezcoins/daten/lib/supabase';
import { wasOnboarded } from '../lib/onboarding';

import { Explanation } from '@kiezcoins/ui/components/Content';
import { EmailSignIn } from '@kiezcoins/ui/components/EmailSignIn';
import { LegalLinks } from '@kiezcoins/ui/components/LegalLinks';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { MIN_PASSWORD, sendCode, signInOrUpWithPassword, verifyCode } from '@kiezcoins/daten/lib/signIn';
import { useLook } from '@kiezcoins/ui/theme/look';
import { DESKTOP_FLOW_WIDTH } from '@kiezcoins/ui/theme/layout';

/**
 * Anmelden im Kalender: dasselbe Formular wie in KiezCoins (`EmailSignIn`), dasselbe Konto. Ohne Gastkonto
 * (Fahrplan: Gastkonten werden nach 7 Tagen gelöscht) und ohne Fragen beim ersten Start. Am Desktop in der Spalte der
 * Vorlage „Ablauf“ mittig wie das Anmelden in KiezCoins (Maria, 2026-12-28: „Bitte zentral“).
 */
export default function SignIn() {
  useLook();
  const router = useRouter();
  return (
    // Schritt 1 von 2 des Onboardings (Blatt M), Kopf wie das Anmelden in KiezCoins: nur ‹, Titel einmal mit Schritt darunter.
    // ‹ führt zum Film mit „Kalender nutzen“, der keinen Namen hat: Pfeil allein (sonst stünde dort „Zurück zum Feed“)
    <SubScreen title="Anmelden" subtitle="Schritt 1 von 2" navigation="back" onLeadingPress={() => router.replace('/willkommen')} backLabel="" column={DESKTOP_FLOW_WIDTH}>
      <Explanation
        question="Wie melde ich mich an?"
        answer="Gib zuerst Deine E-Mail-Adresse ein. Danach versendet das System einen Code an Dich, und Du legst Dein Passwort fest."
      />
      <EmailSignIn ways={{ sendCode, verifyCode, signInOrUpWithPassword, minPassword: MIN_PASSWORD }} onSignedIn={async () => {
          // Neu auf diesem Gerät: weiter zu Schritt 2 „Kalender verbinden“
          const { data } = await supabase.auth.getUser();
          const id = data.user?.id;
          router.replace(id && (await wasOnboarded(id)) ? '/' : '/verbinden');
        }}
        // Konto mit Deckname und Passwort wie in KiezCoins (Blatt M)
        onNoEmail={() => router.push('/ohne-mail')}
      />
      <LegalLinks open={(doc) => Linking.openURL(`https://app.kiezcoins.de/legal/${doc}`)} />
    </SubScreen>
  );
}
