import { Linking, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';

import { CalendarSettings } from '@kiezcoins/routine/CalendarSettings';
import { readyToSignOut } from '@kiezcoins/daten/lib/offline';
import { signOut, useSession } from '@kiezcoins/daten/lib/session';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { NavRow } from '@kiezcoins/ui/components/Rows';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { ClaudeConsent } from '../components/ClaudeConsent';
import { Mitteilungen } from '../components/Mitteilungen';
import { SpeechSwitch } from '../components/SpeechSwitch';
import { speechSupported } from '../lib/speech';
import { CLAUDE_READY } from '../lib/readMessage';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { appLook, lookName, useLook } from '@kiezcoins/ui/theme/look';
import { space } from '@kiezcoins/ui/theme/tokens';

/**
 * Dein Konto im Kalender: verbundene Kalender (dieselben Einstellungen wie in KiezCoins unter Funktionen › Kalender),
 * Mitteilungen auf diesem Gerät, Anmeldung und Abmelden. Konto und Kalender gelten für beide Apps.
 */
export default function Account() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { loading, session } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  return (
    <SubScreen title="Dein Konto" navigation="back" onLeadingPress={goBack} backLabel="Zurück zu Heute" column={DESKTOP_MENU_WIDTH}>
      <View style={{ gap: space[32] }}>
        <View>
          {/* Was der Kalender zeigt, eigene und gemeinsame Kalender (Blatt F); am Desktop steht es links neben dem Kalender */}
          <NavRow label="Deine Kalender" onPress={() => router.push('/deine-kalender')} />
          {/* Tagesbeginn und Feierabend (Blatt M) */}
          <NavRow label="Dein Tag" onPress={() => router.push('/dein-tag')} />
          {/* Vorschläge für Aufgaben ohne Uhrzeit (Blatt I); neben „Dein Tag“, weil beide den Tag ordnen */}
          <NavRow label="Passende Zeiten" onPress={() => router.push('/passende-zeiten')} />
          {/* Für die geschätzte Fahrzeit (Blatt G), nur ein gerundeter Punkt, nur für Dich */}
          <NavRow label="Zuhause" onPress={() => router.push('/zuhause')} />
          {/* Kiez oder Mono, hell oder dunkel: dieselbe Auswahl wie in KiezCoins (Maria, 2026-12-29) */}
          <NavRow label="Look" value={lookName(appLook.look)} onPress={() => router.push('/look')} />
        </View>
        <FieldGroup heading label="Kalender">
          <CalendarSettings />
        </FieldGroup>
        <FieldGroup heading label="Mitteilungen">
          <Mitteilungen />
        </FieldGroup>
        {speechSupported ? (
          <FieldGroup heading label="Sprechen">
            <SpeechSwitch />
          </FieldGroup>
        ) : null}
        {/* Widerruf der Einwilligung aus „Mit Claude probieren“ (Datenschutz › Termine aus Nachrichten) */}
        {CLAUDE_READY ? (
          <FieldGroup heading label="Termine aus Nachrichten">
            <ClaudeConsent />
          </FieldGroup>
        ) : null}
        <FieldGroup heading label="Anmeldung">
          {/* E-Mail und Passwort ändern: dasselbe Konto, die Seite dafür hat die Web-App */}
          <NavRow label="E-Mail und Passwort" value={session.user.email ?? ''} iconEnd="external" onPress={() => Linking.openURL('https://app.kiezcoins.de/account/credentials')} />
          <Button
            label="Abmelden"
            variant="secondary"
            onPress={async () => {
              // Was ohne Netz eingetragen ist und noch wartet, ginge beim Abmelden verloren: erst nachsenden oder fragen
              if (!(await readyToSignOut(session.user.id))) return;
              signOut().finally(() => router.replace('/willkommen'));
            }}
          />
        </FieldGroup>
      </View>
    </SubScreen>
  );
}
