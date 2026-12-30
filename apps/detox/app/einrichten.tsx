import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useRouter } from 'expo-router';

import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { Explanation, Notice } from '@kiezcoins/ui/components/Content';
import { PageHead, SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useLook } from '@kiezcoins/ui/theme/look';

import { accessStatus, requestAccess, type Access } from '../lib/shield';

/** Erster Start: Zugriff auf die Bildschirmzeit erlauben. Ohne ihn sperrt Detox nichts. */
export default function Setup() {
  useLook();
  const router = useRouter();
  const [access, setAccess] = useState<Access>(accessStatus());
  const allow = async () => {
    const result = await requestAccess();
    setAccess(result);
    if (result === 'approved') router.replace('/');
  };
  return (
    <SubScreen
      title="KiezCoins Digital Detox"
      navigation="back"
      onLeadingPress={() => {}}
      header={<View style={{ height: 44 }} />}
      actions={access === 'denied' ? <Button label="Einstellungen öffnen" onPress={() => Linking.openSettings()} /> : <Button label="Bildschirmzeit erlauben" onPress={allow} />}
    >
      <PageHead title={t('KiezCoins Digital Detox')} />
      <Explanation
        question={t('Was braucht Detox?')}
        answer={t('Zugriff auf die Bildschirmzeit. Damit sperrt das iPhone die Apps zu Deinen Zeiten, auch wenn Detox geschlossen ist. Welche Apps es sind, weiß nur Apple, nicht Detox.')}
      />
      {access === 'denied' ? <Notice variant="warning" message={t('Ohne Zugriff auf die Bildschirmzeit kann Detox nichts sperren. Erlauben lässt er sich in den Einstellungen bei Detox.')} /> : null}
    </SubScreen>
  );
}
