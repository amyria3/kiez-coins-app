import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, StyleSheet, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';

import { giveConsent, hasConsent } from '@kiezcoins/daten/data/consent';
import { loadReminders } from '@kiezcoins/daten/data/reminders';
import { useSession } from '@kiezcoins/daten/lib/session';
import { CalendarSettings } from '@kiezcoins/routine/CalendarSettings';
import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { KaterCard, Notice, SettingsSections } from '@kiezcoins/ui/components/Content';
import { PageHead, SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { DESKTOP_FLOW_WIDTH, useDesktop } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { color, size, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { markOnboarded } from '../lib/onboarding';

const MARIA = { source: require('../assets/menschen/maria-arkadieff.jpg') as number, label: 'Maria Arkadieff' };

/**
 * Schritt 2 von 2: Kalender verbinden (Onboarding Blatt M, Wortlaut von Maria Arkadieff, 2026-12-28). Wer KiezCoins
 * schon nutzt, liest, dass die Termine da sind; ein neues Konto begrüßt Maria. Die Schalter sind dieselben wie in
 * „Deine Kalender“ (Blatt M). „Weiter“ überspringt; ein neues Konto stimmt damit den Bedingungen zu, wie in KiezCoins.
 */
export default function Verbinden() {
  useLook();
  const router = useRouter();
  const { desktop } = useDesktop();
  const { loading, session } = useSession();
  const me = session?.user.id;
  const [known, setKnown] = useState<boolean | null>(null);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!me) return;
    hasConsent(me).then(setKnown);
    loadReminders().then((l) => setCount(l?.length ?? 0));
  }, [me]);
  if (loading) return null;
  if (!session || !me) return <Redirect href="/willkommen" />;

  const done = async () => {
    setBusy(true);
    // Ohne Netz unbekannt: lieber die Zustimmung einholen als ohne starten
    if (known !== true && !(await giveConsent(me))) {
      setBusy(false);
      Alert.alert(t('Hat nicht geklappt'), t('Deine Zustimmung ist nicht gespeichert. Du bleibst bei diesem Schritt.'));
      return;
    }
    await markOnboarded(me);
    setBusy(false);
    router.replace('/');
  };
  const legal = (doc: string) => Linking.openURL(`https://app.kiezcoins.de/legal/${doc}`);

  return (
    <SubScreen
      title=""
      navigation="back"
      onLeadingPress={() => {}}
      // Am Desktop in der Spalte der Vorlage „Ablauf“ wie Schritt 1 (2026-12-29, Prüfung: sonst volle Breite)
      column={DESKTOP_FLOW_WIDTH}
      // Angemeldet gibt es kein Zurück zum Anmelden: statt der Leiste nur ihr Raum, wie auf der ersten Seite
      header={<View style={{ height: size.control }} />}
      actions={<Button label="Weiter" busy={busy} disabled={busy} onPress={done} />}
    >
      {/* Begrüßung und Seitenkopf als ein Block ohne Abstand der Rollfläche dazwischen (statt negativem Rand am Kopf) */}
      <View>
        <View style={desktop ? styles.greetDesk : undefined}>
          {known === null ? null : known ? (
            <Notice message={t('Du bist mit Deinem KiezCoins-Konto angemeldet. Deine {n} Termine und Aufgaben aus KiezCoins sind schon da.', { n: count })} />
          ) : (
            <KaterCard face={MARIA}>Yey! Ich freue mich riesig, dass Du hier bist!</KaterCard>
          )}
        </View>
        <PageHead title={t('Kalender verbinden')} note={t('Schritt 2 von 2')} />
      </View>
      <SettingsSections>
        <View style={styles.block}>
          <Text style={styles.lead}>Du kannst Termine bei uns anlegen und verwalten.</Text>
          <Text style={styles.lead}>Du kannst aber auch Termine aus anderen Kalendern bei uns einbinden.</Text>
          {Platform.OS === 'ios' ? <Text style={styles.lead}>Für einen schnellen Start empfehlen wir, zuerst den Zugriff über die iOS-Schnittstelle zu erlauben.</Text> : null}
        </View>
        <View style={styles.block}>
          <CalendarSettings importOnly />
          <Text style={styles.caption}>
            Du kannst Kalender auch später unter{' '}
            <Text style={styles.link} accessibilityRole="link" onPress={() => router.push('/deine-kalender')}>
              Deine Kalender
            </Text>{' '}
            verbinden und trennen.
          </Text>
        </View>
      </SettingsSections>
      {known === false ? (
        <Text style={styles.caption}>
          Mit „Weiter“ bestätigst Du, dass Du mindestens 18 Jahre alt bist, die Nutzungsbedingungen und die Community-Regeln akzeptierst und die Datenschutzerklärung gelesen hast.{' '}
          <Text style={styles.link} accessibilityRole="link" onPress={() => legal('bedingungen')}>
            Bedingungen
          </Text>{' '}
          ·{' '}
          <Text style={styles.link} accessibilityRole="link" onPress={() => legal('regeln')}>
            Regeln
          </Text>{' '}
          ·{' '}
          <Text style={styles.link} accessibilityRole="link" onPress={() => legal('datenschutz')}>
            Datenschutz
          </Text>
        </Text>
      ) : null}
    </SubScreen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    greetDesk: { marginBottom: space[24] },
    block: { gap: space[12] },
    lead: { ...text.body, color: color.text.primary },
    caption: { ...text.caption, color: color.text.secondary },
    link: { textDecorationLine: 'underline' },
  }),
);
