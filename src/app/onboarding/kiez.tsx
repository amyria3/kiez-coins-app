import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from '@kiezcoins/ui/components/T';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { InfoRow, KaterCard, QuestionHint } from '@kiezcoins/ui/components/Content';
import { TextField } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { salutation } from '../../data/format';
import { findPlace, LocationDenied, postalCodeOf } from '@kiezcoins/daten/data/location';
import { POSTAL_CODE_REQUIRED } from '../../data/testPhase';
import { useStore } from '../../data/store';
import { themed, color, text } from '@kiezcoins/ui/theme/tokens';
import { t } from '@kiezcoins/sprache/texts';
import { useNudge } from '@kiezcoins/ui/components/Nudge';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

type Step = 'start' | 'searching' | 'found' | 'manual';

/**
 * Route `onboarding/kiez`. Figma: `onboarding/kiez`.
 * Der Standort wird einmal grob abgefragt und auf dem Gerät in Ortsteil, Postleitzahl und Stadt umgewandelt.
 * Gespeichert wird nur dieser Kiez. Aus dem Konto (`from=app`) lässt er sich jederzeit neu bestimmen.
 */
export default function Kiez() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  /** `from=app`: aus der App heraus aufgerufen, danach zurück statt weiter im Onboarding */
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { profile, dispatch } = useStore();
  const [step, setStep] = useState<Step>('start');
  const [found, setFound] = useState('');
  const [manual, setManual] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const manualField = useNudge();

  const next = (kiez?: string) => {
    dispatch({ type: 'updateProfile', patch: { kiez } });
    if (from) goBack();
    else router.push('/onboarding/code-of-conduct');
  };

  const locate = async () => {
    setStep('searching');
    setProblem(null);
    try {
      const place = await findPlace();
      setFound(place.kiez);
      setStep('found');
    } catch (error) {
      // Ohne Freigabe kein Hinweis, nur das Feld (Daria, 24.10.2026)
      // Technischer Grund klein dahinter, damit sich die Ursache finden lässt (Daria, 30.10.2026)
      setProblem(
        error instanceof LocationDenied
          ? null
          : `${t('Wir haben hier ein technisches Problem. Ich kann Deinen Kiez gerade nicht finden.')}${(error as Error)?.message ? ` (${(error as Error).message})` : ''}`,
      );
      setStep('manual');
    }
  };

  const manualValid = POSTAL_CODE_REQUIRED
    ? !!postalCodeOf(manual) && manual.trim().length >= 7
    : manual.trim().length >= 3;

  const actions =
    step === 'found' ? (
      <>
        <Button label="Passt" onPress={() => next(found)} />
        <Button label="Stimmt nicht, von Hand eingeben" variant="ghost" onPress={() => setStep('manual')} />
      </>
    ) : step === 'manual' ? (
      <>
        <Button label="Passt" onPress={() => next(manual.trim())} disabled={!manualValid}
          whyDisabled={() =>
            manualField.nudge(
              POSTAL_CODE_REQUIRED
                ? 'Mit Postleitzahl, zum Beispiel „Alt-West, 04177 Leipzig“.'
                : 'Trage Deinen Ortsteil ein, zum Beispiel „Alt-West, 04177 Leipzig“.',
            )
          }
        />
        <Button label="Standort noch einmal suchen" variant="ghost" onPress={locate} />
      </>
    ) : (
      <>
        <Button busy={step === 'searching'}
          label={step === 'searching' ? 'Kiez wird gesucht …' : 'Standort verwenden'}
          onPress={locate}
          disabled={step === 'searching'}
        />
        {from ? null : <Button label="Später festlegen" variant="ghost" onPress={() => next(undefined)} />}
      </>
    );

  return (
    <SubScreen
      title="Dein Kiez"
      subtitle={from ? undefined : 'Schritt 3 von 5'}
      navigation="back"
      onLeadingPress={goBack}
      actions={actions}
    >
      <KaterCard>
        {step === 'found'
          ? t('Ahoi, {anrede}! Ist das Dein Heimathafen?', { anrede: salutation(profile) })
          : t('Ahoi, {anrede}! Wo liegt Dein Heimathafen? Melde Dich, wenn Du zuhause bist.', {
              anrede: salutation(profile),
            })}
      </KaterCard>
      {from && profile.kiez ? <InfoRow icon="map-pin" value={t('Bisher: {kiez}', { kiez: profile.kiez })} /> : null}
      {step === 'found' ? <InfoRow icon="map-pin" value={found} /> : null}
      {step === 'manual' ? (
        <>
          {problem ? <Text style={styles.problem}>{problem}</Text> : null}
          <TextField
            label="Ortsteil, Postleitzahl und Ort" required
        nudge={manualField}
            helperText={
              POSTAL_CODE_REQUIRED
                ? 'Zum Beispiel „Prenzlauer Berg, 10437 Berlin“. Die Postleitzahl ist notwendig.'
                : 'Zum Beispiel „Prenzlauer Berg, 10437 Berlin“.'
            }
            value={manual}
            onChangeText={setManual}
            maxLength={80}
          />
        </>
      ) : null}
      <QuestionHint question="Was speichert KiezCoins von meinem Standort?" answer="Nur Deinen Kiez, nie Deinen genauen Standort. Ohne Kiez liest Du mit und postest Bilder und Me-Challenges. Für We-Challenges braucht die App Deinen Kiez." />
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  problem: { ...text.body, color: color.accent.signal },
}));
