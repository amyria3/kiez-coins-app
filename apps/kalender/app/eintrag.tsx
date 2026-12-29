import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { loadGroupEntries, type GroupEntry } from '@kiezcoins/daten/data/groupCalendar';
import { capitalize, localDate } from '@kiezcoins/daten/data/reminderDates';
import { useSession } from '@kiezcoins/daten/lib/session';
import { ACTIONS } from '@kiezcoins/ui/lib/actions';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { color, font, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { GroupEntryActions, GroupEntryDetail, groupEntryWhen } from '../components/GroupEntryDetail';

/**
 * Eintrag eines gemeinsamen Kalenders, geöffnet (Blatt E, Handy): ansehen und mit „Bin dabei“ oder „Kann nicht“
 * antworten, „Bearbeiten“ oben rechts öffnet das Formular. `tag`: der Tag, an dem er geöffnet wurde (feste Wochentage).
 */
export default function GroupEntryPage() {
  useLook();
  const goBack = useGoBack();
  const router = useRouter();
  const { session, loading } = useSession();
  const { id, tag } = useLocalSearchParams<{ id?: string; tag?: string }>();
  const day = tag ?? localDate();
  const [entry, setEntry] = useState<GroupEntry | null | undefined>(undefined);
  const load = useCallback(() => {
    if (!id) return;
    void loadGroupEntries()
      .catch(() => null)
      .then((all) => setEntry(all ? (all.find((x) => x.id === id) ?? null) : null));
  }, [id]);
  useFocusEffect(load);

  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  if (!id || entry === null) return <Redirect href="/" />;
  const me = session.user.id;
  return (
    <SubScreen
      title={entry ? capitalize(entry.want) : ''}
      subtitle={entry ? groupEntryWhen(entry, day) : undefined}
      navigation="back"
      onLeadingPress={goBack}
      backLabel="Zurück zu Tag"
      column={DESKTOP_MENU_WIDTH}
      trailing={
        entry ? (
          <Text style={styles.action} accessibilityRole="button" onPress={() => router.push(`/neu?gruppe=${entry.id}`)}>
            {ACTIONS.edit.label}
          </Text>
        ) : null
      }
      actions={entry ? <GroupEntryActions e={entry} me={me} day={day} onChanged={load} /> : null}
    >
      {entry ? <GroupEntryDetail e={entry} me={me} /> : null}
    </SubScreen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    action: { ...text.small, fontFamily: font.medium, color: color.text.primary, paddingHorizontal: space[8], paddingVertical: space[12] },
  }),
);
