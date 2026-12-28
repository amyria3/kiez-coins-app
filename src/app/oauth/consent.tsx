import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';

import { Button } from '@kiezcoins/ui/components/Button';
import { Explanation, Notice } from '@kiezcoins/ui/components/Content';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useAuth } from '../../data/auth';
import { rememberConsent } from '../../data/pendingConsent';
import { t } from '@kiezcoins/sprache/texts';
import { supabase } from '@kiezcoins/daten/lib/supabase';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `oauth/consent` (Daria, 2026-11-29): Zustimmung, wenn eine KI (Claude, ChatGPT) sich mit dem KiezCoins-Konto
 * verbinden will. Supabase Auth (OAuth-2.1-Server) schickt die Person mit `authorization_id` hierher; die Adresse
 * steht in Supabase unter Authentication › OAuth Server › Authorization Path. Ohne Anmeldung merkt sich die App
 * die Anfrage und kommt nach dem Anmelden zurück (pendingConsent.ts).
 * Was die KI darf, legt die Edge Function `ki` fest; dieser Text muss dazu passen.
 */
export default function OAuthConsent() {
  useLook();
  const { authorization_id: param } = useLocalSearchParams<{ authorization_id?: string }>();
  const authorizationId = typeof param === 'string' ? param : '';
  const { session, loading } = useAuth();
  const [client, setClient] = useState<{ name: string; host: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState<'approve' | 'deny' | null>(null);

  const leave = (url: string) => {
    if (Platform.OS === 'web') globalThis.location.assign(url);
    else Linking.openURL(url).catch(() => undefined);
  };

  const userId = session?.user.id;
  useEffect(() => {
    if (loading || !authorizationId) return;
    if (!userId) {
      rememberConsent(authorizationId).then(() => router.replace('/onboarding/welcome'));
      return;
    }
    // Nur das Ergebnis des letzten Abrufs zählt (2026-11-29: ein später ankommender Fehler einer abgelaufenen
    // Anfrage verdeckte die Knöpfe)
    let current = true;
    setFailed(null);
    supabase.auth.oauth.getAuthorizationDetails(authorizationId).then(({ data, error }) => {
      if (!current) return;
      if (error || !data) {
        setFailed(error?.message ?? 'unbekannt');
        return;
      }
      // Schon früher zugestimmt: direkt zurück zur KI
      if (!('authorization_id' in data)) {
        leave(data.redirect_url);
        return;
      }
      // Ziel der Weiterleitung zeigen: Mit freier Registrierung kann sich jeder Client einen Namen geben
      let host = '';
      try {
        host = new URL(data.redirect_uri).host;
      } catch {
        host = data.redirect_uri;
      }
      setClient({ name: data.client.name || 'Eine KI', host });
    });
    return () => {
      current = false;
    };
    // Erneuerte Tokens ändern `session`, nicht die Person: deshalb nur userId als Abhängigkeit
  }, [authorizationId, userId, loading]);

  const decide = async (approve: boolean) => {
    setBusy(approve ? 'approve' : 'deny');
    const call = approve ? supabase.auth.oauth.approveAuthorization : supabase.auth.oauth.denyAuthorization;
    const { data, error } = await call.call(supabase.auth.oauth, authorizationId, { skipBrowserRedirect: true });
    if (error || !data) {
      setBusy(null);
      setFailed(error?.message ?? 'unbekannt');
      return;
    }
    leave(data.redirect_url);
  };

  const actions = client ? (
    <View style={{ gap: 8 }}>
      <Button label="Erlauben" onPress={() => decide(true)} busy={busy === 'approve'} disabled={!!busy} />
      <Button label="Ablehnen" variant="secondary" onPress={() => decide(false)} busy={busy === 'deny'} disabled={!!busy} />
    </View>
  ) : null;

  return (
    <SubScreen title="KI verbinden" navigation="close" onLeadingPress={() => router.replace('/feed')} actions={actions}>
      {!authorizationId ? (
        <Notice variant="warning" message="Dieser Link ist unvollständig. Starte die Verbindung in Deiner KI noch einmal." />
      ) : client ? (
        <>
          <Explanation
            question={t('{name} möchte mit Deinem Konto arbeiten', { name: client.name })}
            answer="Die KI darf in Deinem Namen Posts anlegen, als Entwurf speichern und auf Deine verbundenen Plattformen weiterposten. Sie sieht, welche Plattformen verbunden sind. Chats, Coins und Zahlungen erreicht sie nicht."
          />
          <Explanation
            question="Wohin gehen die Daten?"
            answer="Was die KI anlegt oder liest, geht an den Anbieter Deiner KI, zum Beispiel Anthropic oder OpenAI. Die Verbindung trennst Du jederzeit in der KI."
          />
          <Notice message={t('Nach dem Erlauben geht es weiter zu {host}. Erlaube nur, wenn Du die Verbindung gerade selbst gestartet hast.', { host: client.host })} />
          {failed ? (
            <Notice variant="warning" message={t('Das hat nicht geklappt ({grund}). Starte die Verbindung in Deiner KI noch einmal.', { grund: failed })} />
          ) : null}
        </>
      ) : failed ? (
        <Notice variant="warning" message={t('Das hat nicht geklappt ({grund}). Starte die Verbindung in Deiner KI noch einmal.', { grund: failed })} />
      ) : (
        <Notice message="Es wird geprüft, wer sich verbinden möchte …" />
      )}
    </SubScreen>
  );
}
