import { useEffect, useState } from 'react';
import { Linking, StyleSheet } from 'react-native';

import { errorText } from '@kiezcoins/daten/lib/errors';
import { useAccount } from '@kiezcoins/daten/lib/account';
import { SwitchRow } from '@kiezcoins/ui/components/Form';
import { NavRow } from '@kiezcoins/ui/components/Rows';
import { Text } from '@kiezcoins/ui/components/T';
import { t } from '@kiezcoins/sprache/texts';
import { APP_NAME } from '@kiezcoins/sprache/appNames';
import { color, text, themed } from '@kiezcoins/ui/theme/tokens';
import { pushChanged } from '../lib/account';
import { calendarPushOn, calendarPushSupported, disableCalendarPush } from '../lib/push';
import { turnOnCalendarPush } from '../lib/pushOn';

/**
 * Mitteilungen unter Dein Konto, wie in KiezCoins unter Benachrichtigungen › Auf diesem Gerät: Der Schalter meldet nur
 * dieses Gerät an oder ab, beim Einschalten wird der Schalter am Konto wieder gesetzt, falls er aus war. Was kommt
 * (Tagesplan, vor Terminen und Fristen, Schubser vom Kater), regeln die Schalter unter „Wofür?“ in KiezCoins; sie gelten
 * für alle Geräte. Ist der Kalender auf einem Handy angemeldet, kommen Erinnerungen dort und nicht mehr in KiezCoins
 * (supabase/functions/push/geraete.ts), damit nichts doppelt kommt.
 *
 * Im Browser teilt der Kalender die Anmeldung mit KiezCoins (./lib/push.ts): dort nur der Weg zu den Einstellungen.
 */
export function Mitteilungen() {
  const { userId } = useAccount();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (calendarPushSupported) calendarPushOn().then(setOn, () => setOn(false));
  }, []);

  if (!calendarPushSupported)
    return (
      <NavRow
        label="Mitteilungen"
        value={t('In {social} einstellen', { social: APP_NAME.social })}
        iconEnd="external"
        onPress={() => Linking.openURL('https://app.kiezcoins.de/account/notifications')}
      />
    );

  const toggle = async (next: boolean) => {
    if (busy || !userId) return;
    setBusy(true);
    setProblem(null);
    try {
      if (next) {
        if (!(await turnOnCalendarPush(userId))) {
          setProblem('Mitteilungen sind für den Kalender nicht erlaubt. Erlaube sie in den Einstellungen des Handys.');
          return;
        }
      } else {
        await disableCalendarPush();
        pushChanged();
      }
      setOn(next);
    } catch (error) {
      // Wie in KiezCoins unter Benachrichtigungen: sagen, was passiert ist, der Schalter bleibt, wie er war
      setProblem(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SwitchRow
        label="Mitteilungen"
        description={on ? 'Auf diesem Gerät eingeschaltet' : 'Auf diesem Gerät ausgeschaltet'}
        value={!!on}
        onValueChange={toggle}
      />
      {problem ? <Text style={styles.error}>{problem}</Text> : null}
    </>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    error: { ...text.hint, color: color.accent.error },
  }),
);
