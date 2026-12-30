import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';

import { placePoint } from '@kiezcoins/daten/data/placeSearch';
import type { Point } from '@kiezcoins/daten/data/travel';
import { loadHome, saveHome } from '@kiezcoins/daten/data/travelTimes';
import { useSession } from '@kiezcoins/daten/lib/session';
import { PlaceField } from '@kiezcoins/routine/PlaceField';
import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import type { SaveState } from '@kiezcoins/ui/components/SaveMark';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';

/**
 * Zuhause für die geschätzte Fahrzeit (Blatt G, Entscheidung 2026-12-29): gespeichert wird nur ein auf etwa 100 m
 * gerundeter Punkt, keine Adresse, und nur Du liest ihn (`travel_home`). Teil von „Deine Orte“ (2026-12-30).
 */
export default function Zuhause() {
  useLook();
  const goBack = useGoBack();
  const { loading, session } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  return (
    <SubScreen title="Zuhause" navigation="back" onLeadingPress={goBack} backLabel="Zurück zu Deinen Orten" column={DESKTOP_MENU_WIDTH}>
      <Home />
    </SubScreen>
  );
}

function Home() {
  const [home, setHome] = useState<Point | null | undefined>(undefined);
  const [place, setPlace] = useState('');
  const [saveState, setSaveState] = useState<SaveState>();

  useEffect(() => {
    loadHome().then(setHome, () => setHome(null));
  }, []);

  const store = async (text: string) => {
    if (text.trim().length < 3) return;
    setSaveState('saving');
    const point = await placePoint(text).catch(() => null);
    const ok = !!point && (await saveHome(point));
    if (!ok) {
      setSaveState(undefined);
      return Alert.alert(t('Hat nicht geklappt'), point ? t('Dein Zuhause ist nicht gespeichert.') : t('Diesen Ort finden wir nicht. Versuch es mit Straße und Ort.'));
    }
    setHome(point);
    setPlace('');
    setSaveState('saved');
  };

  const remove = async () => {
    if (!(await saveHome(null))) return Alert.alert(t('Hat nicht geklappt'), t('Dein Zuhause ist noch gespeichert.'));
    setHome(null);
  };

  if (home === undefined) return null;
  return (
    <View style={styles.all}>
      <Text style={styles.intro}>
        {t('Von zu Hause rechnet der Kalender den Weg zu einem Termin, wenn kein Termin davor und kein anderer Ort passt. Gespeichert wird nur ein auf 100 m gerundeter Punkt, keine Adresse. Niemand sonst sieht ihn, auch nicht in gemeinsamen Kalendern.')}
      </Text>
      {home ? <Text style={styles.state}>{t('Dein Zuhause ist gespeichert. Ein neuer Ort ersetzt es.')}</Text> : null}
      <PlaceField value={place} onChange={setPlace} saveState={saveState} />
      <Button label="Speichern" disabled={place.trim().length < 3} onPress={() => void store(place)} />
      {home ? <Button label="Zuhause entfernen" variant="secondary" onPress={() => void remove()} /> : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    all: { gap: space[24] },
    intro: { ...text.body, color: color.text.secondary },
    state: { ...text.body, color: color.text.primary },
  }),
);
