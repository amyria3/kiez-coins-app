import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { Redirect } from 'expo-router';

import { localDate } from '@kiezcoins/daten/data/reminderDates';
import { loadSuggestTimes, saveSuggestTimes } from '@kiezcoins/daten/data/reminders';
import { useSession } from '@kiezcoins/daten/lib/session';
import { alertChoiceNotSaved } from '@kiezcoins/daten/lib/errors';
import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup, SettingsSections } from '@kiezcoins/ui/components/Content';
import { SwitchRow } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { changeSuggestStore } from '../lib/suggestStore';
import { DURATION_CLAUDE_READY, loadDurationClaude, saveDurationClaude } from '../lib/durationClaude';

/**
 * Passende Zeiten (Blatt I, Einstellungen): der Schalter dort, wo er wirkt, „Dauer mit Claude schätzen“ und
 * „Gelerntes löschen“. Den Schalter für Claude zeigt die Seite erst, wenn die Function `dauer` läuft
 * (`DURATION_CLAUDE_READY`); ein Schalter ohne Wirkung steht hier nicht.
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
  // Dauer mit Claude schätzen (Maria Arkadieff, 2026-12-30: „Ja“): zuerst aus, gilt auf diesem Gerät
  const [claude, setClaude] = useState(false);
  useEffect(() => {
    loadSuggestTimes(me).then(setOn);
    loadDurationClaude().then(setClaude);
  }, [me]);
  if (on === null) return null;
  const toggleClaude = (next: boolean) => {
    setClaude(next);
    saveDurationClaude(next).then((ok) => {
      if (ok) return;
      setClaude(!next);
      alertChoiceNotSaved();
    });
  };
  const toggle = (next: boolean) => {
    setOn(next);
    saveSuggestTimes(me, next).then((ok) => {
      if (ok) return;
      setOn(!next);
      alertChoiceNotSaved();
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
  // Aufbau wie jede Einstellungsseite: Abschnitt mit Überschrift (`FieldGroup heading`), Schalter mit Erklärung darunter,
  // Handlung als Knopf wie „Abmelden“ in Deinem Konto (Maria Arkadieff, 2026-12-30: „wie sonst strukturiert“)
  return (
    <SettingsSections>
      <FieldGroup heading label="Vorschläge">
        <SwitchRow
          label="Passende Zeiten vorschlagen"
          description="Um für Aufgaben und Habits ohne Uhrzeit eine passende Zeit vorschlagen zu können, merkt sich die App, wann Du ähnliche Aufgaben sonst erledigst."
          value={on}
          onValueChange={toggle}
        />
        <Button label="Gelerntes löschen" variant="secondary" onPress={forget} />
        {DURATION_CLAUDE_READY ? (
          <SwitchRow
            label="Dauer mit Claude schätzen"
            description="Beim Anlegen schlägt Claude vor, wie lange eine Aufgabe dauert. Dafür geht ihr Titel an Anthropic, den Anbieter von Claude."
            value={claude}
            onValueChange={toggleClaude}
          />
        ) : null}
      </FieldGroup>
    </SettingsSections>
  );
}
