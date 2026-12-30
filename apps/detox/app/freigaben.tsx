import { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup, Notice } from '@kiezcoins/ui/components/Content';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { space, themed } from '@kiezcoins/ui/theme/tokens';

import { answer, errorText, openRequests } from '../lib/notfall';

type Request = { id: string; name: string; plan: string; seit: string };

/** Für die Vertrauensperson: offene Bitten um Freigabe, je eine mit „Freigeben“ und „Ablehnen“ (Maria, 2026-12-29) */
export default function Releases() {
  useLook();
  const goBack = useGoBack();
  const [list, setList] = useState<Request[] | null>(null);

  const load = useCallback(() => {
    openRequests().then((r) => setList(r.bitten), (e) => { setList([]); Alert.alert(t('Nicht geladen'), errorText(e)); });
  }, []);
  useFocusEffect(load);

  const reply = (r: Request, yes: boolean) =>
    answer(r.id, yes).then(load, (e) => Alert.alert(t('Nicht gesendet'), errorText(e)));

  const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return (
    <SubScreen title="Bitten um Freigabe" navigation="back" onLeadingPress={goBack} backLabel="Zurück zu Deinen Sperrzeiten">
      {list && list.length === 0 ? <Notice message={t('Gerade bittet niemand um Freigabe.')} /> : null}
      {(list ?? []).map((r) => (
        <FieldGroup key={r.id} label={t('{wer} um {zeit}', { wer: r.name || t('Ohne Namen'), zeit: time(r.seit) })}>
          <View style={styles.request}>
            <Notice message={t('Bittet im Notfall, die laufende Sperrzeit „{plan}“ freizugeben.', { plan: r.plan })} />
            <View style={styles.actions}>
              <Button label="Freigeben" onPress={() => reply(r, true)} />
              <Button label="Ablehnen" variant="ghost" onPress={() => reply(r, false)} />
            </View>
          </View>
        </FieldGroup>
      ))}
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({ request: { gap: space[16] }, actions: { gap: space[2] } }));
