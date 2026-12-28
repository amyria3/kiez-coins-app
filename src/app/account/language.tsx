import { useState } from 'react';
import { Alert, DevSettings, View } from 'react-native';
import { router as appRouter } from 'expo-router';

import { Notice } from '@kiezcoins/ui/components/Content';
import { RadioOption } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import {
  deviceLanguage,
  getLanguageChoice,
  languages,
  needsRestartForDirection,
  setLanguage,
  t,
  type Lang,
} from '@kiezcoins/sprache/texts';
import { space } from '@kiezcoins/ui/theme/tokens';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `account/language` (Dein Konto › Sprache). Standard ist die Sprache des Handys.
 * Arabisch und Hebräisch laufen von rechts nach links. Auf iOS und Android gilt die neue Richtung nach einem Neustart.
 */
export default function Language() {
  useLook();
  const goBack = useGoBack();
  const [choice, setChoice] = useState<Lang | 'auto'>(getLanguageChoice());
  const device = languages.find((l) => l.code === deviceLanguage())?.name ?? 'Deutsch';

  const choose = async (next: Lang | 'auto') => {
    setChoice(next);
    await setLanguage(next);
    // Die Navigation baut sich in der neuen Sprache neu auf. Zurück auf diesen Screen.
    setTimeout(() => {
      appRouter.push('/account');
      appRouter.push('/account/language');
    }, 60);
    if (needsRestartForDirection()) {
      Alert.alert(t('Neustart nötig'), t('Die Schreibrichtung ändert sich nach einem Neustart der App.'), [
        { text: t('Später'), style: 'cancel' },
        { text: t('Jetzt neu starten'), onPress: () => (__DEV__ ? DevSettings.reload() : undefined) },
      ]);
    }
  };

  return (
    <SubScreen title="Sprache" navigation="back" onLeadingPress={goBack}>
      <Notice message="Welche Sprache möchtest Du für die App festlegen?" />
      <View style={{ gap: space[8] }}>
        <RadioOption label={t('Wie das Handy ({sprache})', { sprache: device })} selected={choice === 'auto'} onPress={() => choose('auto')} />
        {languages.map((l) => (
          <RadioOption key={l.code} label={l.name} selected={choice === l.code} onPress={() => choose(l.code)} />
        ))}
      </View>
    </SubScreen>
  );
}
