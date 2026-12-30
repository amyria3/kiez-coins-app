import { StyleSheet } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import { capitalize } from '@kiezcoins/daten/data/reminderDates';
import { useSession } from '@kiezcoins/daten/lib/session';
import { Button } from '@kiezcoins/ui/components/Button';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { ACTIONS } from '@kiezcoins/ui/lib/actions';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { color, font, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { useHabitDetail } from '../components/HabitPanel';

/**
 * Habit geöffnet als eigene Seite (Blatt H, 2026-12-28), für Links von außen. Aus Habits und Stats öffnet es sich in der
 * Zelle fürs Bearbeiten (`EntryAside`); der Inhalt ist derselbe (`HabitPanel`). Bearbeiten öffnet das Formular.
 */
export default function HabitDetail() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { session, loading } = useSession();
  // `von=habits`: aus Habits geöffnet, der Weg zurück heißt dann so (sonst aus Stats)
  const { id, von } = useLocalSearchParams<{ id?: string; von?: string }>();
  const habit = useHabitDetail(id);
  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  // Ohne id (Link unvollständig) zurück zum Tag statt einer leeren Seite, wie /eintrag (2026-12-30)
  if (!id) return <Redirect href="/" />;
  const r = habit.r;
  if (habit.state && !r) return <Redirect href="/" />;
  return (
    <SubScreen
      title={r ? capitalize(r.want) : ''}
      subtitle={habit.subtitle}
      navigation="back"
      onLeadingPress={goBack}
      backLabel={von === 'habits' ? 'Zurück zu Habits' : 'Zurück zu Stats'}
      column={DESKTOP_MENU_WIDTH}
      trailing={
        r ? (
          <Text style={styles.action} accessibilityRole="button" onPress={() => router.push(`/neu?id=${r.id}`)}>
            {ACTIONS.edit.label}
          </Text>
        ) : null
      }
      actions={r ? <Button label={r.doneToday ? ACTIONS.undo.label : ACTIONS.done.label} onPress={() => habit.tick()} disabled={habit.busy} /> : null}
    >
      {habit.body}
    </SubScreen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    // Kopf-Aktion wie „Neuer Stapel“ im Stapel
    action: { ...text.small, fontFamily: font.medium, color: color.text.primary, paddingHorizontal: space[8], paddingVertical: space[12] },
  }),
);
