import { StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';

import { Button } from '../../components/Button';
import { AreaSwitches } from '../../components/AreaSwitches';
import { KaterCard, QuestionHint, SettingsSections } from '../../components/Content';
import { PageHead, SubScreen } from '../../components/Screen';
import { Text } from '../../components/T';
import { useAuth } from '../../data/auth';
import { claimStrangerHandle } from '../../data/remote';
import { t } from '../../data/texts';
import { homeAfterOnboarding } from '../../data/pendingInvite';
import { useStore } from '../../data/store';
import { useFaceShown, useRoutineShown } from '../../data/features';
import { useRoutineAvailable } from '../../data/routine';
import { useFeature } from '../../data/unlock';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TOUR_OFFER_DELAY_MS, TOUR_OFFER_KEY } from '../../data/tour';
import { useGoBack } from '../../lib/goBack';
import { useLook } from '../../theme/look';
import { themed, color, text } from '../../theme/tokens';

/**
 * Route `onboarding/features`, Schritt 2 nach dem Anmelden: „Was möchtest Du tun?“ mit den Bereichen
 * (AreaSwitches, Maria Arkadieff, 2026-12-20). Die einzelnen Schalter und den Standard gibt es unter
 * „Dein Konto › Funktionen“. Die Wahl liegt am Konto (featuresAccount.ts).
 *
 * Seit 2026-12-20 (Maria Arkadieff: „Also 1 und 5“) hat das Onboarding nur noch Anmelden, diesen Schritt und
 * „Wohin zuerst?“ (`onboarding/start`), dazwischen das Hallo des Katers (`onboarding/gesicht`), wenn hier „mich vom
 * Kater anschauen lassen“ an ist (Maria Arkadieff, 2026-12-22):
 * - Deckname: Das Konto heißt zuerst „Stranger-ksjg875“ (strangerHandle.ts); Schritt 3 bietet „Deckname & Profilbild
 *   anpassen“ an, dort auch das grammatische Geschlecht.
 * - Kiez: fragt die App, wenn er gebraucht wird (`useRequireKiez` in data/kiez.ts), sonst unter Dein Konto › Profil.
 * - Wertekodex: Statt vier Schaltern ein Satz über „Weiter“. Das Tippen auf „Weiter“ ist die Zustimmung und
 *   speichert dieselben drei Zeitstempel wie vorher die Seite `onboarding/code-of-conduct`.
 */
const MARIA = { source: require('../../../assets/menschen/maria-arkadieff.jpg') as number, label: 'Maria Arkadieff' };

export default function OnboardingFeatures() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { dispatch, profile, mode } = useStore();
  const userId = useAuth().session?.user.id;
  // „mich vom Kater anschauen lassen“ an: erst sein Hallo (onboarding/gesicht), dann „Wohin zuerst?“
  const faceShown = useFaceShown();
  const routineShown = useRoutineShown();
  const routineAvailable = useRoutineAvailable();
  const faceAvailable = useFeature('gesicht');
  const faceChosen = faceShown && routineShown && routineAvailable && faceAvailable;
  // Der Schritt „Nachrichten“ (Berechtigungen, onboarding/push) ist ausgeblendet (Daria, 28.10.2026).
  // Hier endet das Onboarding; Push bleibt aus und lässt sich später im Konto einschalten.
  const finish = async () => {
    // Kein Deckname (Code-Weg, Testkonto): vergebenen setzen. Ohne-E-Mail-Konten haben ihren schon.
    let handle = profile.handle;
    if (!handle?.trim() && mode === 'live' && userId) handle = (await claimStrangerHandle(userId)) ?? handle;
    const now = new Date().toISOString();
    dispatch({
      type: 'updateProfile',
      patch: { onboarded: true, handle, ageConfirmedAt: now, termsAcceptedAt: now, privacyAcceptedAt: now },
    });
    const target = await homeAfterOnboarding();
    // Einladung oder Zustimmung für eine KI wartet: gleich dorthin. Sonst Schritt 3 „Wohin zuerst?“ (onboarding/start).
    if (target === '/feed') {
      router.push(faceChosen ? '/onboarding/gesicht' : '/onboarding/start');
      return;
    }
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
      // Kein Titel im Kopf: Begrüßung und Titel setzt der Inhalt selbst, die Begrüßung steht darüber
      title=""
      navigation="back"
      onLeadingPress={goBack}
      actions={<Button label="Weiter" onPress={finish} />}
    >
      {/* Erst die Begrüßung, kleiner, dann die Frage als Titel (Maria, 2026-12-20: „Erste Zeile kleiner“,
          „mein Avatar aus meiner Visitenkarte“). Das Bild liegt in der App, damit es nicht vom Server abhängt. */}
      <KaterCard face={MARIA}>Ich freue mich riesig, dass Du hier bist!</KaterCard>
      <PageHead title={t('Was möchtest Du tun?')} note={t('Schritt 2 von 3')} />
      <SettingsSections>
        <AreaSwitches />
        <QuestionHint question="Kann ich das später ändern?" answer="Ja. Du kannst alles unter „Dein Konto › Funktionen“ ein- und ausschalten." />
      </SettingsSections>
      <Text style={styles.consent}>
        Mit „Weiter“ bestätigst Du, dass Du mindestens 18 Jahre alt bist, die Nutzungsbedingungen und die Community-Regeln akzeptierst und die Datenschutzerklärung gelesen hast.{' '}
        <Text style={styles.link} accessibilityRole="link" onPress={() => router.push('/legal/bedingungen')}>
          Bedingungen
        </Text>
        {' · '}
        <Text style={styles.link} accessibilityRole="link" onPress={() => router.push('/legal/regeln')}>
          Regeln
        </Text>
        {' · '}
        <Text style={styles.link} accessibilityRole="link" onPress={() => router.push('/legal/datenschutz')}>
          Datenschutz
        </Text>
      </Text>
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  consent: { ...text.caption, color: color.text.secondary },
  link: { textDecorationLine: 'underline' },
}));
