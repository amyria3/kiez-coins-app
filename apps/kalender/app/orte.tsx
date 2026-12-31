import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import type { Point } from '@kiezcoins/daten/data/travel';
import { placeWhen, type TravelPlace } from '@kiezcoins/daten/data/travelStart';
import { loadHome, loadPlaces } from '@kiezcoins/daten/data/travelTimes';
import { canAskHere } from '@kiezcoins/daten/data/hereNow';
import { enableHereStart, setHereStart, setKiezStart, setStartArea, useStartArea } from '@kiezcoins/daten/data/startArea';
import { useAccount } from '@kiezcoins/daten/lib/account';
import { weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { useSession } from '@kiezcoins/daten/lib/session';
import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { SwitchRow } from '@kiezcoins/ui/components/Form';
import { NavRow } from '@kiezcoins/ui/components/Rows';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';

/** Höchstens so viele eigene Orte, wie die Datenbank annimmt (`travel_places_grenze`) */
const MAX_PLACES = 10;

/**
 * Deine Orte (Maria Arkadieff, 2026-12-30, Karte: „Orte mit Tagen und Uhrzeit“): Zuhause und weitere Orte, von denen
 * der Kalender den Weg zu einem Termin rechnet. Je Ort nur ein gerundeter Punkt, nur für die Person selbst.
 */
export default function Orte() {
  useLook();
  const goBack = useGoBack();
  // Aus dem Formular („Zu Deinen Orten“) führt Zurück dorthin, nicht ins Konto: Der Link sagt, wohin er führt
  const { von } = useLocalSearchParams<{ von?: string }>();
  const { loading, session } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  return (
    <SubScreen title="Deine Orte" navigation="back" onLeadingPress={goBack} backLabel={von === 'eintrag' ? 'Zurück zum Eintrag' : 'Zurück zu Deinem Konto'} column={DESKTOP_MENU_WIDTH}>
      <List />
    </SubScreen>
  );
}

function List() {
  const router = useRouter();
  const [data, setData] = useState<{ home: Point | null; places: TravelPlace[] } | null>(null);
  const { kiez } = useAccount();
  const kiezName = kiez?.trim();
  const { kiezOn, area, hereOn } = useStartArea();
  const hereShown = hereOn && canAskHere();
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      Promise.all([loadHome().catch(() => null), loadPlaces()]).then(([home, places]) => alive && setData({ home, places }));
      return () => {
        alive = false;
      };
    }, []),
  );
  if (!data) return null;
  return (
    <View style={styles.all}>
      <Text style={styles.intro}>
        Um Dir sagen zu können, wann Du zu einem Termin losmusst, rechnet der Kalender vom Ort, an dem Du vorher bist.
      </Text>
      <View>
        <NavRow label="Zuhause" value={data.home ? undefined : t('nicht eingetragen')} onPress={() => router.push('/zuhause')} />
        {data.places.map((p) => (
          <NavRow key={p.id} label={p.name} value={placeWhen(p, weekdayShort) || undefined} onPress={() => router.push({ pathname: '/ort', params: { id: p.id } })} />
        ))}
      </View>
      {data.places.length < MAX_PLACES ? <Button label="Ort hinzufügen" variant="secondary" icon="plus" onPress={() => router.push('/ort')} /> : null}
      <FieldGroup label="Wovon der Kalender rechnet">
        <View style={styles.steps}>
          <Text style={styles.step}>1. Vom Ort des Termins davor, wenn er höchstens 2 Stunden vorher endet</Text>
          <Text style={styles.step}>2. Vom Ort, an dem Du zu dieser Zeit bist, zum Beispiel bei der Arbeit</Text>
          <Text style={styles.step}>3. Von zu Hause</Text>
          {hereShown ? <Text style={styles.step}>4. Von dort, wo Du gerade bist, wenn der Termin in den nächsten 12 Stunden beginnt</Text> : null}
          {area ? (
            <Text noTranslate style={styles.step}>
              {t('{n}. Ab {name}, wenn nichts davon passt', { n: hereShown ? 5 : 4, name: area.name })}
            </Text>
          ) : kiezName && kiezOn ? (
            <Text noTranslate style={styles.step}>
              {t('{n}. Ab Deinem Kiez {kiez}, wenn nichts davon passt', { n: hereShown ? 5 : 4, kiez: kiezName })}
            </Text>
          ) : null}
        </View>
      </FieldGroup>
      {/* Startpunkt, wenn nichts anderes passt (Maria Arkadieff, 2026-12-30): Schalter ab Werk an, nur auf dem Gerät */}
      {area ? (
        <SwitchRow
          noTranslate
          label={t('Ab {name} schätzen', { name: area.name })}
          description={t('Diesen Ort hast Du eingetragen, als der Kalender nach einem Startpunkt gefragt hat. Ausschalten vergisst ihn.')}
          value
          onValueChange={() => setStartArea(null)}
        />
      ) : kiezName ? (
        <SwitchRow
          noTranslate
          label={t('Ab {kiez} schätzen', { kiez: kiezName })}
          description={t('Ohne passenden eigenen Ort rechnet der Kalender von der Mitte Deines Kiezes. Das ist ungenauer als ein eigener Ort.')}
          value={kiezOn}
          onValueChange={setKiezStart}
        />
      ) : null}
      {canAskHere() ? (
        <SwitchRow
          label="Kurz vorher vom Standort schätzen"
          description="Beginnt ein Termin in den nächsten 12 Stunden, fragt der Kalender beim Schätzen einmal, wo Du bist. Der Standort wird nicht gespeichert."
          value={hereOn}
          onValueChange={(on) => (on ? void enableHereStart() : setHereStart(false))}
        />
      ) : null}
      <Text style={styles.small}>
        Von jedem Ort speichern wir nur einen auf 100 m gerundeten Punkt, keine Adresse. Niemand sonst sieht Deine Orte, auch nicht in gemeinsamen Kalendern.
      </Text>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    all: { gap: space[24] },
    intro: { ...text.body, color: color.text.secondary },
    steps: { gap: space[8] },
    step: { ...text.body, color: color.text.primary },
    small: { ...text.small, color: color.text.secondary },
  }),
);
