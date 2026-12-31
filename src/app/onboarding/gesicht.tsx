import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { CHAT_GAP_CHANGE, ChatReply, KaterCard } from '@kiezcoins/ui/components/Content';
import { FACE_LOOK_LABEL, useKaterLook } from '../../components/routine/katerLook';
import { PageHead, SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { t } from '@kiezcoins/sprache/texts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { space, themed } from '@kiezcoins/ui/theme/tokens';

/**
 * Route `onboarding/gesicht`: Hallo vom Kater mit „Gesicht zeigen“ (Maria Arkadieff, 2026-12-22: „Hallo-Screen im
 * Onboarding, wenn beim Onboarding ausgewählt“). Kommt nach „Was möchtest Du tun?“, wenn dort „dem Kater mein Gesicht
 * zeigen“ an ist, und vor „Wohin zuerst?“. Der Kater rät hier ohne KI, wie die Person wirkt; später im Gespräch auf
 * „Auf eine Frotzerei“ geht der Ausdruck an das Modell. Ausprobieren ist freiwillig, „Weiter“ geht immer.
 */
export default function OnboardingFace() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const look = useKaterLook();
  return (
    <SubScreen
      title=""
      navigation="back"
      onLeadingPress={goBack}
      actions={<Button label="Weiter" onPress={() => router.push('/onboarding/start')} />}
    >
      {/* Begrüßung und Seitenkopf als ein Block ohne Abstand der Rollfläche dazwischen (statt negativem Rand am Kopf) */}
      <View>
        <View style={styles.greeting}>
          <KaterCard>{t('Moin! Ich bin der Kater. Jeden Tag frag ich Dich, wie’s Dir geht.')}</KaterCard>
        </View>
        <PageHead title={t('Darf ich Dich mal anschauen?')} />
      </View>
      {look.step === 'bereit' ? (
        <View style={styles.ask}>
          <ChatReply label={FACE_LOOK_LABEL} sent={false} onPress={look.start} />
          {look.hint}
        </View>
      ) : (
        <View>{look.view}</View>
      )}
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  // Wie „Wohin zuerst?“: etwas Luft zwischen Begrüßung und Überschrift
  greeting: { marginBottom: space[16] },
  // Derselbe Abstand wie die gesendete Antwort danach, damit nichts springt
  ask: { marginTop: CHAT_GAP_CHANGE },
}));
