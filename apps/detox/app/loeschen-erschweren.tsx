import { Linking } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { SetupSteps } from '@kiezcoins/ui/components/SetupSteps';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Kater-Hilfe „Wir gehen nicht! (Löschen der App erschweren)“ (Maria Arkadieff, 2026-12-29). Löschen der App oder
 * Entziehen des Zugriffs beendet jede Sperre. Halten lässt sie nur iOS selbst: Bildschirmzeit-Code und „Apps löschen:
 * Nicht erlauben“ (Doku `kiez-coins/konzept/Apps_sperren.md`).
 */
export default function HarderToDelete() {
  useLook();
  const goBack = useGoBack();
  return (
    <SubScreen title="Löschen erschweren" navigation="back" onLeadingPress={goBack} backLabel="Zurück zu Deinen Sperrzeiten">
      <SetupSteps
        question={t('Wie wird das Löschen von Detox schwerer?')}
        intro={t('Mit drei Schritten in den Einstellungen des iPhones. Am besten legt eine Vertrauensperson den Code fest, dann kennst Du ihn nicht.')}
        steps={[
          t('Öffne „Einstellungen“ › „Bildschirmzeit“ und tippe auf „Bildschirmzeit-Code verwenden“. Lass Deine Vertrauensperson den Code eingeben.'),
          t('Tippe auf „Inhalts- & Datenschutzbeschränkungen“ und schalte sie ein.'),
          t('Öffne darin die Käufe im App Store und stelle „Apps löschen“ auf „Nicht erlauben“. Dann lassen sich Detox und der Zugriff auf die Bildschirmzeit nur noch mit dem Code entfernen.'),
        ]}
      >
        <Button label="Einstellungen öffnen" onPress={() => Linking.openURL('App-prefs:SCREEN_TIME').catch(() => Linking.openSettings())} />
      </SetupSteps>
    </SubScreen>
  );
}
