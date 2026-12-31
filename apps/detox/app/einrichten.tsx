import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { useRouter } from 'expo-router';

import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { Explanation, Notice } from '@kiezcoins/ui/components/Content';
import { PageHead, SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useLook } from '@kiezcoins/ui/theme/look';

import { accessStatus, requestAccess, type Access } from '../lib/shield';
import { loadPlans } from '../lib/store';

/**
 * Erster Start: Zugriff auf die Bildschirmzeit erlauben. Ohne ihn sperrt Detox nichts.
 * Auch nach dem Entziehen (Einstellungen › Bildschirmzeit) landet man hier. Gibt es dann schon eingeschaltete
 * Sperrzeiten, sagt die Seite, dass sie gerade nicht wirken (Konzept Apps_sperren, „Gesetzt“: Zugriff entzogen).
 */
export default function Setup() {
  useLook();
  const router = useRouter();
  const [access, setAccess] = useState<Access>(accessStatus());
  const [hasPlans, setHasPlans] = useState(false);
  useEffect(() => {
    loadPlans().then((p) => setHasPlans(p.some((x) => x.on)), () => {});
  }, []);
  const allow = async () => {
    const result = await requestAccess();
    setAccess(result);
    if (result === 'approved') router.replace('/');
  };
  return (
    <SubScreen
      ownHead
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
      {hasPlans || access === 'denied' ? (
        <Notice
          variant="warning"
          message={[
            hasPlans ? t('Detox hat keinen Zugriff mehr auf die Bildschirmzeit. Deine Sperrzeiten wirken gerade nicht.') : t('Ohne Zugriff auf die Bildschirmzeit kann Detox nichts sperren.'),
            access === 'denied' ? t('Erlauben lässt er sich in den Einstellungen bei Detox.') : '',
          ].filter(Boolean).join(' ')}
        />
      ) : null}
    </SubScreen>
  );
}
