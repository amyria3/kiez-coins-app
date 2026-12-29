import { Alert, Pressable, Text as RNText, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';

import type { DayRow } from '@kiezcoins/daten/data/dayRows';
import { capitalize } from '@kiezcoins/daten/data/reminderDates';
import { saveSuggest } from '@kiezcoins/daten/data/reminders';
import { clockOf, MIN_HITS, type Suggestion } from '@kiezcoins/daten/data/suggestTimes';
import { useSession } from '@kiezcoins/daten/lib/session';
import { DAYTIME_LABEL } from '@kiezcoins/routine/PlanFields';
import { t } from '@kiezcoins/sprache/texts';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { Section, detail } from '../components/DetailSection';
import { shownSuggestions } from '../lib/shownSuggestions';

/**
 * Warum diese Zeit? (Blatt I): alle drei Gründe eines Vorschlags, die Haken, was heute frei ist und die Dauer. Darunter
 * der Weg, für diesen Eintrag keine Vorschläge mehr zu bekommen.
 */
export default function WhyThisTime() {
  useLook();
  const goBack = useGoBack();
  const { session, loading } = useSession();
  const { key } = useLocalSearchParams<{ key?: string }>();
  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  const row = key ? shownSuggestions.get(key) : undefined;
  // Nach einem Neuladen ist der Vorschlag nicht mehr gemerkt: zurück zum Tag, dort steht er neu
  if (!row?.suggestion || !row.time) return <Redirect href="/" />;
  const s = row.suggestion;
  const habit = !!row.habit;
  const never = () =>
    void saveSuggest(row.id, false).then((ok) => (ok ? goBack() : Alert.alert(t('Hat nicht geklappt'), t('Das ist nicht gespeichert. Der Kalender schlägt weiter Zeiten vor.'))));
  return (
    <SubScreen
      title={t('{title} um {time}', { title: capitalize(row.title), time: row.time })}
      subtitle={kindOf(row, s)}
      navigation="back"
      onLeadingPress={goBack}
      backLabel="Zurück zu Tag"
      column={DESKTOP_MENU_WIDTH}
    >
      <View>
        {s.why.kind === 'daytime' ? (
          <Section label={t('Passt am besten')}>
            <Text style={detail.value}>{t(DAYTIME_LABEL[s.why.daytime])}</Text>
          </Section>
        ) : (
          <Section label={t('Bisher abgehakt')}>
            <Text style={detail.value}>
              {s.why.kind === 'habit'
                ? t(s.why.weekend ? 'Am Wochenende meist {from} bis {to} Uhr, {hits} von {of} Mal' : 'Werktags meist {from} bis {to} Uhr, {hits} von {of} Mal', {
                    from: String(s.why.from / 60),
                    to: String(s.why.to / 60),
                    hits: s.why.hits,
                    of: s.why.of,
                  })
                : t('Noch zu selten, um daraus zu lernen. Ab {count} Haken schlägt der Kalender Deine übliche Zeit vor, bis dahin die erste freie.', { count: MIN_HITS })}
            </Text>
          </Section>
        )}
        <Section label={t('Heute frei')}>
          <Text noTranslate style={detail.value}>
            {freeText(s)}
          </Text>
        </Section>
        <Section label={t('Dauer')}>
          <Text style={detail.value}>{s.lengthGuessed ? t('Ohne Angabe gilt eine halbe Stunde.') : t('{count} Minuten, von Dir eingetragen', { count: s.length })}</Text>
        </Section>
        <Section label="">
          <Text style={detail.soft}>{t('Der Vorschlag wird nur auf diesem Gerät berechnet.')}</Text>
          {row.source === 'reminder' ? (
            <Pressable onPress={never} accessibilityRole="button" style={({ pressed }) => [{ marginTop: 12 }, pressed && detail.pressed]}>
              <RNText style={detail.link}>{t(habit ? 'Für dieses Habit keine Vorschläge' : 'Für diese Aufgabe keine Vorschläge')}</RNText>
            </Pressable>
          ) : null}
        </Section>
      </View>
    </SubScreen>
  );
}

/** „Habit · jeden Tag · 30 Min.“ */
function kindOf(row: DayRow, s: Suggestion): string {
  const parts = [row.habit ? t('Habit') : row.group ? row.group.name : t('Aufgabe')];
  if (row.habit?.daily) parts.push(t('jeden Tag'));
  else if (row.habit?.left !== undefined) parts.push(t('diese Woche noch {n}-mal', { n: row.habit.left }));
  parts.push(t('{count} Min.', { count: s.length }));
  return parts.join(' · ');
}

/** „15:45 bis 19:30, zwischen „Jonas abholen“ und „Elternabend““ */
function freeText(s: Suggestion): string {
  const span = t('{from} bis {to}', { from: clockOf(s.freeFrom), to: clockOf(s.freeUntil) });
  const { before, after } = s.between;
  const where =
    before && after
      ? t('zwischen „{before}“ und „{after}“', { before: capitalize(before), after: capitalize(after) })
      : before
        ? t('nach „{before}“', { before: capitalize(before) })
        : after
          ? t('vor „{after}“', { after: capitalize(after) })
          : '';
  return where ? `${span}, ${where}` : span;
}
