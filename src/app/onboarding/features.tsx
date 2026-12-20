import { useRouter } from 'expo-router';

import { Button } from '../../components/Button';
import { AreaSwitches } from '../../components/AreaSwitches';
import { QuestionHint, SettingsSections } from '../../components/Content';
import { SubScreen } from '../../components/Screen';
import { homeAfterOnboarding } from '../../data/pendingInvite';
import { useStore } from '../../data/store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TOUR_OFFER_DELAY_MS, TOUR_OFFER_KEY } from '../../data/tour';
import { useGoBack } from '../../lib/goBack';
import { useLook } from '../../theme/look';

/**
 * Route `onboarding/features`, Schritt 5 nach dem Kodex und letzter Schritt: „Was möchtest Du?“ mit den Bereichen
 * (AreaSwitches, Maria Arkadieff, 2026-12-20). Die einzelnen Schalter und den Standard gibt es unter
 * „Dein Konto › Funktionen“. Die Wahl liegt am Konto (featuresAccount.ts).
 */
export default function OnboardingFeatures() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { dispatch } = useStore();
  // Der Schritt „Nachrichten“ (Berechtigungen, onboarding/push) ist ausgeblendet (Daria, 28.10.2026).
  // Hier endet das Onboarding; Push bleibt aus und lässt sich später im Konto einschalten.
  const finish = async () => {
    dispatch({ type: 'updateProfile', patch: { onboarded: true } });
    const target = await homeAfterOnboarding();
    // Die Tour kommt nicht mehr sofort, sondern als Frage etwa 5 Minuten später (TourOffer, Daria, 28.10.2026)
    try {
      await AsyncStorage.setItem(TOUR_OFFER_KEY, String(Date.now() + TOUR_OFFER_DELAY_MS));
    } catch {
      // dann fragt die App nicht; die Tour bleibt im Konto erreichbar
    }
    router.dismissAll();
    router.replace(target as never);
  };
  return (
    <SubScreen
      title="Was möchtest Du?"
      subtitle="Schritt 5 von 5"
      navigation="back"
      onLeadingPress={goBack}
      actions={<Button label="Weiter" onPress={finish} />}
    >
      <SettingsSections>
        <AreaSwitches />
        <QuestionHint question="Kann ich das später ändern?" answer="Ja. Du kannst alles unter „Dein Konto › Funktionen“ ein- und ausschalten." />
      </SettingsSections>
    </SubScreen>
  );
}
