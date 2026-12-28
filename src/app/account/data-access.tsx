import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@kiezcoins/ui/components/T';

import { FieldGroup, Notice, QuestionHint, SettingsSections } from '@kiezcoins/ui/components/Content';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { loadMyDataAccess, type DataAccess } from '../../data/dataAccess';
import { formatDateLong } from '../../data/format';
import { errorText } from '../../data/remote';
import { useStore } from '../../data/store';
import { localeTag, t } from '@kiezcoins/sprache/texts';
import { themed, color, radius, space, text } from '@kiezcoins/ui/theme/tokens';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `account/data-access` (Push aus „Dein Konto“): ob jemand aus dem Team Deine Daten abgerufen hat
 * (Daria, 27.10.2026). Gezielte Abrufe stehen einzeln da, automatische Vorgänge getrennt darunter.
 */
export default function DataAccessScreen() {
  useLook();
  const goBack = useGoBack();
  const { mode } = useStore();
  const [entries, setEntries] = useState<DataAccess[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'live') {
      setEntries([]);
      return;
    }
    loadMyDataAccess().then(setEntries, (error) => {
      setFailed(errorText(error));
      setEntries([]);
    });
  }, [mode]);

  const byTeam = entries?.filter((e) => e.kind === 'person') ?? [];
  const automatic = entries?.find((e) => e.kind === 'automatisch');

  return (
    <SubScreen title="Abrufe Deiner Daten" navigation="back" onLeadingPress={goBack}>
      <Text style={styles.body}>
        Hier siehst Du, ob jemand aus dem Team Deine persönlichen Daten abgerufen hat. Bisher protokolliert das System jeden Abruf Deiner privaten Chats.
      </Text>
      {/* Wie im Chat: erst der Hinweis, dann die Frage, dann die Antwort (Daria, 2026-11-09) */}
      {failed ? <Notice variant="warning" message={t('Protokoll nicht geladen: {error}', { error: failed })} /> : null}
      {/* 2 bis 3 Sätze zur Verschlüsselung (Daria, 27.10.2026) */}
      <QuestionHint
        question="Kann das Team meine Nachrichten lesen?"
        answer="Ja, das Team kann Deine Nachrichten abrufen. Jeden Abruf siehst Du hier. Geplant ist eine Ende-zu-Ende-Verschlüsselung: Dann lesen nur Du und die Person, mit der Du schreibst, Eure Nachrichten."
      />
      {/* Abschnitte wie auf „Funktionen“ (SettingsSections, Daria, 2026-12-02) */}
      <SettingsSections>
      <FieldGroup heading label="Vom Team abgerufen">
        {entries && byTeam.length === 0 ? <Text style={styles.secondary}>Niemand aus dem Team hat Deine Chats abgerufen.</Text> : null}
        {byTeam.map((e) => (
          <Entry key={e.createdAt + e.actor} entry={e} />
        ))}
      </FieldGroup>
      {automatic ? (
        <FieldGroup heading label="Automatisch">
          <Entry entry={automatic} />
        </FieldGroup>
      ) : null}
      </SettingsSections>
    </SubScreen>
  );
}

function when(iso: string): string {
  const time = new Date(iso).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' });
  return t('{date}, {time} Uhr', { date: formatDateLong(iso), time });
}

function Entry({ entry }: { entry: DataAccess }) {
  return (
    <View style={styles.entry}>
      <Text style={styles.label}>{when(entry.createdAt)}</Text>
      {entry.kind === 'person' ? (
        <>
          <Text style={styles.body}>{t('Chat geöffnet von {actor}', { actor: entry.actor })}</Text>
          <Text style={styles.secondary}>{t('Grund: {reason}', { reason: entry.reason })}</Text>
        </>
      ) : (
        <Text style={styles.secondary}>{entry.reason}</Text>
      )}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  entry: {
    gap: space[4],
    padding: space[12],
    borderRadius: radius.md,
    backgroundColor: color.bg.surface,
  },
  label: { ...text.caption, color: color.text.secondary },
  body: { ...text.body, color: color.text.primary },
  secondary: { ...text.body, color: color.text.secondary },
}));
