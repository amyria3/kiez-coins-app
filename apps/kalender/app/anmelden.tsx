import { Linking, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Explanation } from '@kiezcoins/ui/components/Content';
import { EmailSignIn } from '@kiezcoins/ui/components/EmailSignIn';
import { LegalLinks } from '@kiezcoins/ui/components/LegalLinks';
import { PageHead, SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { t } from '@kiezcoins/sprache/texts';
import { MIN_PASSWORD, sendCode, signInOrUpWithPassword, verifyCode } from '@kiezcoins/daten/lib/signIn';
import { useLook } from '@kiezcoins/ui/theme/look';
import { size } from '@kiezcoins/ui/theme/tokens';

/**
 * Anmelden im Kalender: dasselbe Formular wie in KiezCoins (`EmailSignIn`), dasselbe Konto. Ohne Gastkonto
 * (Fahrplan: Gastkonten werden nach 7 Tagen gelöscht) und ohne Fragen beim ersten Start.
 */
export default function SignIn() {
  useLook();
  const router = useRouter();
  return (
    <SubScreen title="Anmelden" navigation="back" onLeadingPress={() => {}} header={<View style={{ height: size.control }} />}>
      {/* Erste Seite ohne Zurück: Statt der Leiste nur ihr Raum, der Titel steht wie sonst darunter */}
      <PageHead title={t('Anmelden')} />
      <Explanation
        question="Wie melde ich mich an?"
        answer="Gib zuerst Deine E-Mail-Adresse ein. Danach versendet das System einen Code an Dich, und Du legst Dein Passwort fest."
      />
      <EmailSignIn ways={{ sendCode, verifyCode, signInOrUpWithPassword, minPassword: MIN_PASSWORD }} onSignedIn={async () => router.replace('/')} />
      <LegalLinks open={(doc) => Linking.openURL(`https://app.kiezcoins.de/legal/${doc}`)} />
    </SubScreen>
  );
}
