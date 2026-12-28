import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Explanation } from '@kiezcoins/ui/components/Content';
import { NavRow } from '@kiezcoins/ui/components/Rows';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useAuth } from '../../data/auth';
import { themed, space } from '@kiezcoins/ui/theme/tokens';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/** Route `account/credentials` (Push aus „Dein Konto“): Zugangsdaten, also E-Mail und Passwort. */
export default function Credentials() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { session, hasPassword, noEmail, isTest } = useAuth();

  return (
    <SubScreen title="Zugangsdaten" navigation="back" onLeadingPress={goBack}>
      <Explanation
        question="Wie melde ich mich an?"
        answer={isTest
          ? 'Du nutzt ein Testkonto. Es verschwindet nach 7 Tagen oder beim Abmelden. Trage eine E-Mail ein, damit Dein Konto bleibt.'
          : noEmail
          ? 'Du meldest Dich mit Deckname und Passwort an. Trage eine E-Mail nach. Danach versendet das System bei einem vergessenen Passwort eine E-Mail mit einem Code an Dich.'
          : hasPassword
          ? 'Hier änderst Du Deine Adresse oder Dein Passwort. Du kannst immer auch den Code per Mail nutzen.'
          : 'Du meldest Dich per Code an. Mit einem Passwort kannst Du Dich auch ohne Code per Mail anmelden.'}
      />
      <View style={styles.list}>
        <NavRow label="E-Mail" value={isTest ? 'Testkonto' : noEmail ? 'Keine' : (session?.user.email ?? 'Nicht angemeldet')} onPress={() => router.push('/account/email')} />
        <NavRow
          label={hasPassword ? 'Passwort ändern' : 'Passwort hinterlegen'}
          value={hasPassword ? 'Hinterlegt' : 'Noch keins'}
          onPress={() => router.push('/account/password')}
        />
      </View>
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  list: { gap: space[8] },
}));
