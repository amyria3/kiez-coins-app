import { useCallback, useState } from 'react';
import { Alert, AppState, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup, Notice } from '@kiezcoins/ui/components/Content';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { space, themed } from '@kiezcoins/ui/theme/tokens';

import { Conversation } from '../components/Conversation';
import { answer, errorText, openRequests, state, type Person } from '../lib/notfall';

type Request = { id: string; person: string; name: string; plan: string; seit: string };

/**
 * Für die Vertrauensperson, je Person, die ihr vertraut: offene Bitte um Freigabe mit „Freigeben“ und „Ablehnen“
 * (Maria, 2026-12-29), darunter die Unterhaltung mit ihr (Maria, 2026-12-30: „Ich sollte mit ihm / ihr schreiben können“).
 */
/** Wie oft nachgesehen wird, solange die Seite offen und die App im Vordergrund ist (Aufrufgrenze, 2026-12-30) */
const POLL_MS = 10_000;

export default function Releases() {
  useLook();
  const goBack = useGoBack();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [requests, setRequests] = useState<Request[]>([]);

  // `quiet`: beim Nachsehen im Hintergrund ohne Fehlermeldung, die Liste bleibt dann stehen
  const load = useCallback((quiet = false) => {
    Promise.all([state(), openRequests()]).then(
      ([s, r]) => {
        setPeople(s.vertraut);
        setRequests(r.bitten);
      },
      (e) => {
        if (quiet) return;
        setPeople([]);
        Alert.alert(t('Nicht geladen'), errorText(e));
      },
    );
  }, []);
  // Notfallweg: Eine neue Bitte erscheint auch auf der offenen Seite, alle 10 s wie die Nachrichten (Simulator, 2026-12-30:
  // vorher erst nach Zurück und erneutem Öffnen)
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') load(true);
      }, POLL_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  // Bestätigung, damit klar ist, dass die Antwort angekommen ist; die Person bekommt eine Mitteilung (Simulator, 2026-12-30)
  const reply = (r: Request, yes: boolean) =>
    answer(r.id, yes).then(
      () => {
        Alert.alert(yes ? t('Freigegeben') : t('Abgelehnt'), t('Sie bekommt eine Mitteilung.'));
        load();
      },
      (e) => Alert.alert(t('Nicht gesendet'), errorText(e)),
    );

  const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return (
    <SubScreen title="Bitten um Freigabe" navigation="back" onLeadingPress={goBack} backLabel="Zurück zu Deinen Sperrzeiten">
      {people && people.length === 0 ? <Notice message={t('Du bist für niemanden Vertrauensperson.')} /> : null}
      {(people ?? []).map((p) => {
        // Ohne Namen eingeladen: wie in der Mitteilung (Function detox, „bitten“)
        const name = p.name || t('Jemand, der Dir vertraut');
        const open = requests.filter((r) => r.person === p.person);
        return (
          <FieldGroup key={p.person} label={name}>
            <View style={styles.person}>
              {open.length === 0 ? <Notice message={t('Gerade keine Bitte um Freigabe.')} /> : null}
              {open.map((r) => (
                <View key={r.id} style={styles.request}>
                  <Notice message={t('Bittet um {zeit} im Notfall, die laufende Sperrzeit „{plan}“ freizugeben.', { zeit: time(r.seit), plan: r.plan })} />
                  <View style={styles.actions}>
                    <Button label="Freigeben" onPress={() => reply(r, true)} />
                    <Button label="Ablehnen" variant="ghost" onPress={() => reply(r, false)} />
                  </View>
                </View>
              ))}
              <Conversation mit={p.person} name={name} />
            </View>
          </FieldGroup>
        );
      })}
    </SubScreen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    person: { gap: space[24] },
    request: { gap: space[16] },
    actions: { gap: space[2] },
  }),
);
