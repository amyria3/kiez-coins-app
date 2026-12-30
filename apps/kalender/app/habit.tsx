import { useCallback, useState, type ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { linkSource, reminderAt } from '@kiezcoins/daten/data/habitDetail';
import { loadHabitDays } from '@kiezcoins/daten/data/habitDays';
import { habitCount, habitRow, lastDays, type HabitDays } from '@kiezcoins/daten/data/habits';
import { capitalize } from '@kiezcoins/daten/data/reminderDates';
import { loadReminders, markReminderDone, undoReminderDone, type Reminder } from '@kiezcoins/daten/data/reminders';
import { challengeText, goalText } from '@kiezcoins/daten/data/reminderText';
import { useSession } from '@kiezcoins/daten/lib/session';
import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { LinkedText } from '@kiezcoins/ui/components/Content';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { ACTIONS } from '@kiezcoins/ui/lib/actions';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { openInMaps, openLink, shortLinkText } from '@kiezcoins/ui/lib/places';
import { useLook } from '@kiezcoins/ui/theme/look';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { color, font, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { HabitWeek } from '../components/HabitViews';

/**
 * Habit geöffnet (Blatt H, 2026-12-28): die letzten 7 Tage, Ort, Beschreibung, Links, Erinnerung, unten „Heute
 * geschafft“. Bearbeiten öffnet das Formular aus KiezCoins. Abschnitte ohne Inhalt fehlen.
 */
export default function HabitDetail() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { session, loading } = useSession();
  // `von=habits`: aus Habits geöffnet, der Weg zurück heißt dann so (sonst aus Stats)
  const { id, von } = useLocalSearchParams<{ id?: string; von?: string }>();
  const [state, setState] = useState<{ r: Reminder | null; days: HabitDays } | null>(null);
  const [busy, setBusy] = useState(false);
  const now = new Date();
  const week = lastDays(now);

  const load = useCallback(() => {
    if (!id) return;
    void loadReminders().then(async (list) => {
      const r = list?.find((x) => x.id === id) ?? null;
      const days = r ? await loadHabitDays([r.id], week[0], week[week.length - 1]).catch(() => ({ done: new Map(), skipped: new Map() })) : { done: new Map(), skipped: new Map() };
      setState({ r, days });
    });
    // `week` hängt nur am Tag; neu geladen wird beim Öffnen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useFocusEffect(load);

  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  // Ohne id (Link unvollständig) zurück zum Tag statt einer leeren Seite, wie /eintrag (2026-12-30)
  if (!id) return <Redirect href="/" />;
  const r = state?.r;
  if (state && !r) return <Redirect href="/" />;

  const tick = () => {
    if (!r || busy) return;
    setBusy(true);
    (r.doneToday ? undoReminderDone(r.id) : markReminderDone(r.id))
      .then((ok) => {
        if (!ok) throw new Error();
        load();
      })
      .catch(() => Alert.alert(t('Hat nicht geklappt'), t(r.doneToday ? 'Der Haken ist noch da, das Zurücknehmen ist nicht gespeichert.' : 'Der Haken ist nicht gespeichert, der Eintrag ist noch offen.')))
      .finally(() => setBusy(false));
  };

  const row = r && state ? habitRow(r, week, state.days, now) : null;
  const count = r && row ? habitCount(r, row) : null;
  const remind = r ? reminderAt(r.atTime, r.untilTime, r.remindBefore) : null;

  return (
    <SubScreen
      title={r ? capitalize(r.want) : ''}
      // x-mal pro Woche mit Uhrzeit: „3× pro Woche · um 07:30“ wie im Entwurf
      // Me-Challenge dahinter: „3× pro Woche · Me-Challenge, Tag 12 von 30“ (Blatt H)
      subtitle={r ? [r.perWeek && r.atTime ? `${goalText(r)} · ${t('um {time}', { time: r.atTime })}` : goalText(r), challengeText(r)].filter(Boolean).join(' · ') : undefined}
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
      actions={r ? <Button label={r.doneToday ? ACTIONS.undo.label : ACTIONS.done.label} onPress={tick} disabled={busy} /> : null}
    >
      {r && row && count ? (
        <View>
          <View style={styles.week}>
            <HabitWeek row={row} days={week} label={t('{done} von {goal}', { done: count.done, goal: count.of })} />
          </View>
          {r.place ? (
            <Section label="Ort">
              <Text noTranslate style={styles.value}>
                {r.place}
              </Text>
              {/* Öffnet die Karten-App des Geräts, im Browser Google Maps (Apple Karten auf iPhone und iPad) */}
              <Text style={styles.link} accessibilityRole="link" onPress={() => openInMaps(r.place!)}>
                In Karten öffnen
              </Text>
            </Section>
          ) : null}
          {r.description ? (
            <Section label="Beschreibung">
              <LinkedText own value={r.description} style={styles.value} />
            </Section>
          ) : null}
          {/* Alle Links (Blatt H: Spotify, YouTube, beliebig); Quelle grau davor, wie im Entwurf */}
          {r.links?.length ? (
            <Section label={r.links.length > 1 ? 'Links' : 'Link'}>
              {r.links.map((link, i) => (
                <Pressable key={i} onPress={() => openLink(link)} accessibilityRole="link" style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}>
                  <Text noTranslate style={styles.source}>
                    {linkSource(link)}
                  </Text>
                  <Text noTranslate numberOfLines={1} style={[styles.link, styles.grow]}>
                    {shortLinkText(link)}
                  </Text>
                </Pressable>
              ))}
            </Section>
          ) : null}
          {remind ? (
            <Section label="Erinnerung">
              <Text noTranslate style={styles.value}>
                {t('um {time}, {before}', { time: remind.at, before: beforeText(remind.before) })}
              </Text>
            </Section>
          ) : null}
        </View>
      ) : null}
    </SubScreen>
  );
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

/** „15 Minuten vorher“, „1 Stunde vorher“, „1 Tag vorher“ wie die Wahl im Formular */
function beforeText(minutes: number): string {
  if (minutes % 1440 === 0) return minutes === 1440 ? t('1 Tag vorher') : t('{n} Tage vorher', { n: minutes / 1440 });
  if (minutes % 60 === 0) return minutes === 60 ? t('1 Stunde vorher') : t('{n} Stunden vorher', { n: minutes / 60 });
  return t('{n} Minuten vorher', { n: minutes });
}

const styles = themed(() =>
  StyleSheet.create({
    week: { paddingBottom: space[24] },
    // Abschnitte wie im Entwurf: Linie oben, Beschriftung klein und grau, Inhalt in Zeilengröße
    section: { borderTopWidth: 1, borderTopColor: color.line.hairline, paddingVertical: space[16], gap: space[4] },
    label: { ...text.small, color: color.text.secondary },
    value: { ...text.bodyLarge, color: color.text.primary },
    link: { ...text.body, fontFamily: font.medium, color: color.text.primary, textDecorationLine: 'underline' },
    linkRow: { flexDirection: 'row', alignItems: 'baseline', gap: space[12] },
    source: { ...text.body, color: color.text.secondary },
    grow: { flex: 1, minWidth: 0 },
    pressed: { opacity: 0.6 },
    // Kopf-Aktion wie „Neuer Stapel“ im Stapel
    action: { ...text.small, fontFamily: font.medium, color: color.text.primary, paddingHorizontal: space[8], paddingVertical: space[12] },
  }),
);
