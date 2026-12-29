import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';

import type { BreakReason } from '@kiezcoins/daten/data/breaks';
import { startBreak } from '@kiezcoins/daten/data/habitBreaks';
import { addDays, dateIssue, datePartial, localDate, parseDate } from '@kiezcoins/daten/data/reminderDates';
import { useSession } from '@kiezcoins/daten/lib/session';
import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup, TextField } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';

/** Titel wie der Eintrag im Menü, damit klar ist, woher man kommt */
const TITLE: Record<Exclude<BreakReason, 'sick'>, string> = { travel: 'Ich bin auf Reise', plans: 'Ich habe Besuch und andere wichtige Pläne' };

/**
 * Reise oder Besuch mit Enddatum (Maria Arkadieff, 2026-12-29, 11:00 und 11:05): eine Pause für alle Habits von heute
 * bis zum gewählten Tag. Wählen wie beim Datum einer Aufgabe (Chips, dann Datum), ein Tag in der Vergangenheit geht nicht.
 */
export default function Pause() {
  useLook();
  const goBack = useGoBack();
  const { grund } = useLocalSearchParams<{ grund?: string }>();
  const { loading, session } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  const reason = grund === 'plans' ? 'plans' : 'travel';
  return (
    <SubScreen title={TITLE[reason]} navigation="back" onLeadingPress={goBack} backLabel="Zurück zu Habits" column={DESKTOP_MENU_WIDTH}>
      <Until reason={reason} onDone={goBack} />
    </SubScreen>
  );
}

function Until({ reason, onDone }: { reason: Exclude<BreakReason, 'sick'>; onDone: () => void }) {
  const [pick, setPick] = useState<'today' | 'tomorrow' | 'other'>('other');
  const [date, setDate] = useState('');
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const today = localDate();
  const until = pick === 'today' ? today : pick === 'tomorrow' ? localDate(addDays(1)) : parseDate(date);
  // Fehler erst, wenn die Eingabe fertig ist, wie im Formular einer Aufgabe
  const issue = dateIssue(date);
  const error =
    pick !== 'other' || !issue || (focused && datePartial(date)) ? undefined : issue === 'past' ? 'Dieser Tag ist schon vorbei.' : 'Dieses Datum ist ungültig. Bitte so: 2.12. oder 2.12.2026';

  const save = async () => {
    if (!until) return;
    setBusy(true);
    const ok = await startBreak(reason, today, until);
    setBusy(false);
    if (!ok) return Alert.alert(t('Hat nicht geklappt'), t('Die Pause ist nicht gespeichert, Deine Habits sind noch offen.'));
    onDone();
  };

  return (
    <View style={styles.all}>
      <Text style={styles.intro}>
        {t('Ab heute ruhen alle Habits. Die Tage zählen nicht als verpasst und kosten keinen Pausentag. In den Stats stehen sie für sich. Nur Du siehst das.')}
      </Text>
      <FieldGroup label="Bis wann?">
        <ChipGroup>
          <Chip label="Nur heute" selected={pick === 'today'} onPress={() => setPick('today')} />
          <Chip label="Bis morgen" selected={pick === 'tomorrow'} onPress={() => setPick('tomorrow')} />
          <Chip label="Datum" selected={pick === 'other'} onPress={() => setPick('other')} />
        </ChipGroup>
      </FieldGroup>
      {pick === 'other' ? (
        <TextField
          label="Letzter Tag"
          placeholder="z. B. 2.1. oder 2.1.2027"
          value={date}
          onChangeText={setDate}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="numbers-and-punctuation"
          maxLength={10}
          error={error}
        />
      ) : null}
      <Button label="Pause starten" disabled={!until || busy} onPress={() => void save()} />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    all: { gap: space[24] },
    intro: { ...text.body, color: color.text.secondary },
  }),
);
