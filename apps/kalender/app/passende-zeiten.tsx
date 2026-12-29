import { useEffect, useState } from 'react';
import { Alert, Pressable, Text as RNText, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';

import { localDate } from '@kiezcoins/daten/data/reminderDates';
import { loadSuggestTimes, saveSuggestTimes } from '@kiezcoins/daten/data/reminders';
import { useSession } from '@kiezcoins/daten/lib/session';
import { t } from '@kiezcoins/sprache/texts';
import { SwitchRow } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { detail } from '../components/DetailSection';
import { changeSuggestStore } from '../lib/suggestStore';

/**
 * Passende Zeiten (Blatt I, Einstellungen): der Schalter dort, wo er wirkt, und „Gelerntes löschen“. „Mit Claude
 * schätzen“ kommt erst, wenn es die Funktion dafür gibt; ein Schalter ohne Wirkung steht hier nicht.
 */
export default function SuitableTimes() {
  useLook();
  const goBack = useGoBack();
  const { loading, session } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  return (
    <SubScreen title="Passende Zeiten" navigation="back" onLeadingPress={goBack} backLabel="Zurück zu Deinem Konto" column={DESKTOP_MENU_WIDTH}>
      <Settings me={session.user.id} />
    </SubScreen>
  );
}

function Settings({ me }: { me: string }) {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    loadSuggestTimes(me).then(setOn);
  }, [me]);
  if (on === null) return null;
  const toggle = (next: boolean) => {
    setOn(next);
    saveSuggestTimes(me, next).then((ok) => {
      if (ok) return;
      setOn(!next);
      Alert.alert(t('Hat nicht geklappt'), t('Der Schalter ist nicht gespeichert und steht wieder wie vorher.'));
    });
  };
  // Gelernt wird aus den Haken auf diesem Gerät: Löschen heißt, sie ab heute neu zu zählen. Die Haken selbst bleiben.
  const forget = () =>
    Alert.alert(t('Gelerntes löschen?'), t('Der Kalender zählt Deine Haken dann von heute an neu. Die Haken selbst bleiben.'), [
      { text: t('Zurück'), style: 'cancel' },
      {
        text: t('Löschen'),
        style: 'destructive',
        onPress: () =>
          void changeSuggestStore((s) => ({ ...s, learnedFrom: localDate() })).then(
            (v) => v || Alert.alert(t('Hat nicht geklappt'), t('Das Gerät konnte es nicht speichern. Es gilt weiter, was es gelernt hat.')),
          ),
      },
    ]);
  return (
    <View style={styles.all}>
      <Text style={styles.intro}>
        Für Aufgaben und Habits ohne Uhrzeit schlägt der Kalender eine Zeit vor, die in Deinen Tag passt. Dafür merkt er sich, wann Du ähnliche Aufgaben sonst erledigst. Der Kalender verschiebt nichts von selbst.
      </Text>
      <SwitchRow
        label="Passende Zeiten vorschlagen"
        value={on}
        onValueChange={toggle}
      />
      <Pressable onPress={forget} accessibilityRole="button" style={({ pressed }) => pressed && detail.pressed}>
        <RNText style={detail.link}>{t('Gelerntes löschen')}</RNText>
      </Pressable>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    all: { gap: space[24] },
    intro: { ...text.body, color: color.text.secondary },
  }),
);
