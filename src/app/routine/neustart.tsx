import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@kiezcoins/ui/components/Button';
import { CHAT_GAP_SAME, FieldGroup, KaterCard, Notice, QuestionHint } from '@kiezcoins/ui/components/Content';
import { SwitchRow } from '@kiezcoins/ui/components/Form';
import { stateOf } from '../../components/routine/calendar';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { ratingOf, type Rating } from '../../data/checkIn';
import { goalText } from '../../data/katerRoutine';
import { addDays, capitalize, isOnce, loadReminders, loadResetDay, loadResting, loadRoutineDays, localDate, resetRoutine, type Reminder } from '@kiezcoins/daten/data/reminders';
import { localeTag, t } from '@kiezcoins/sprache/texts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { themed, color } from '@kiezcoins/ui/theme/tokens';
import { useColumnGap } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `routine/neustart` (Daria, 2026-11-30: „eine neue Ansicht, genannt Reset oder sowas, auf der ich alle meine
 * wöchentlichen Vorhaben zurücksetze und neu starte“). Neu anfangen heißt:
 * - Was Du geschafft hast, bleibt. Der Kater nennt es zuerst, bewertet es und fragt: „Bock auf Neustart?“
 * - Vor dem Neustart fällt nichts mehr aus: Die schraffierten Tage verschwinden aus dem Kalender (`routine_resets`).
 * - Jedes Vorhaben läuft weiter oder ruht. Ruhen zählt nicht als aufgegeben, und beim nächsten Neustart lässt es
 *   sich wieder einschalten.
 * Ein Neustart ist empfohlen, sobald ein Plan nicht mehr zum Leben passt, zum Beispiel nach einer Krankheit: Neue
 * Anfänge an markanten Tagen stärken Vorsätze (Fresh-Start-Effekt, Dai, Milkman und Riis 2014), eine Kette verpasster
 * Tage lädt eher zum Aufgeben ein.
 */
type Vorhaben = { id: string; want: string; goal: string };

/**
 * Bewertung des Katers (Daria, 2026-11-30: „sowas wie nicht schlecht, wow, stark oder naja“). Bewusst einfach: Einen
 * Vergleich mit anderen, mit der eigenen Geschichte, mit Schlaf und Freizeit gibt es erst mit einer KI. Jede Stufe
 * ermutigt, keine mahnt.
 */
const ratingLine = (r: Rating) =>
  ({
    stark: () => t('Stark! Ich bin beeindruckt.'),
    wow: () => t('Wow, das kann sich sehen lassen.'),
    nichtSchlecht: () => t('Nicht schlecht. Darauf lässt sich aufbauen.'),
    naja: () => t('Naja. Da war wohl einiges los.'),
  })[r]();

export default function RestartScreen() {
  useLook();
  const goBack = useGoBack();
  const router = useRouter();
  const g = useColumnGap();
  const [active, setActive] = useState<Vorhaben[] | null>(null);
  const [resting, setResting] = useState<Vorhaben[]>([]);
  // An: läuft weiter. Aus: ruht. Neu Aufgenommene sind die ruhenden, die hier eingeschaltet werden.
  const [on, setOn] = useState<Record<string, boolean>>({});
  // Drei Nachrichten des Katers (Daria, 2026-11-30): der Stand, seine Bewertung, die Frage
  const [summary, setSummary] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // Nur Wiederkehrendes ist ein Vorhaben; einzelne Termine bleiben, wie sie sind
    const recurring = (r: Reminder) => !isOnce(r);
    loadReminders().then((all) => {
      const list = (all ?? []).filter(recurring).map((r) => ({ id: r.id, want: r.want, goal: goalText(r) }));
      setActive(list);
      setOn((o) => ({ ...Object.fromEntries(list.map((v) => [v.id, true])), ...o }));
    });
    loadResting().then((rows) => {
      const list = rows.map((r) => ({ id: r.id, want: r.want, goal: goalText({ ...r, doneThisWeek: 0 } as Reminder) }));
      setResting(list);
      setOn((o) => ({ ...Object.fromEntries(list.map((v) => [v.id, false])), ...o }));
    });
    // Seit dem letzten Neustart, sonst seit Beginn des Monats davor
    loadResetDay().then(async (since) => {
      const now = new Date();
      const from = since ? new Date(`${since}T00:00:00`) : new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const days = await loadRoutineDays(from, addDays(-1, now));
      const shown = [...new Set([...days.done, ...days.missed])].filter((d) => d < localDate(now));
      const some = shown.filter((d) => days.done.has(d)).length;
      const count = (state: string) => shown.filter((d) => stateOf(days, d).state === state).length;
      const all = count('all');
      // Ab dem ersten Tag, an dem etwas anstand: So passen Datum, Zahlen und Bewertung zusammen
      const first = [...shown].sort()[0];
      if (!some || !first) return setSummary([t('Ein frischer Anfang.'), t('Bock auf Neustart?')]);
      const date = new Intl.DateTimeFormat(localeTag(), { day: 'numeric', month: 'long' }).format(new Date(`${first}T12:00:00`));
      setSummary([
        t('Seit dem {date} hast Du an {some} Tagen etwas geschafft, an {all} davon alles.', { date, some, all }),
        ratingLine(ratingOf(all, count('partial'), count('missed'))),
        t('Bock auf Neustart?'),
      ]);
    }, () => setSummary(null));
  }, []);

  const start = async () => {
    setBusy(true);
    setFailed(false);
    const rest = (active ?? []).filter((v) => !on[v.id]).map((v) => v.id);
    const wake = resting.filter((v) => on[v.id]).map((v) => v.id);
    const ok = await resetRoutine(rest, wake);
    setBusy(false);
    if (!ok) return setFailed(true);
    router.back();
  };

  return (
    <SubScreen
      title="Neu anfangen"
      navigation="close"
      onLeadingPress={goBack}
      motif={{ icon: 'calendar', tint: color.accountCards.activity }}
      actions={<Button label="Neu anfangen" busy={busy} disabled={!active} onPress={start} />}
    >
      <View style={{ gap: g.block }}>
        {summary ? (
          <KaterCard mood="high" then={summary.slice(1)}>
            {summary[0]}
          </KaterCard>
        ) : null}
        <FieldGroup heading label="Deine Vorhaben">
          {(active ?? []).map((v) => (
            <SwitchRow key={v.id} label={capitalize(v.want)} description={on[v.id] ? v.goal : t('Ruht ab heute')} value={!!on[v.id]} onValueChange={(x) => setOn((o) => ({ ...o, [v.id]: x }))} />
          ))}
          {active && !active.length ? <Notice message="Gerade läuft kein Vorhaben." /> : null}
        </FieldGroup>
        {resting.length ? (
          <FieldGroup heading label="Ruht gerade">
            {resting.map((v) => (
              <SwitchRow key={v.id} label={capitalize(v.want)} description={on[v.id] ? v.goal : t('Ruht')} value={!!on[v.id]} onValueChange={(x) => setOn((o) => ({ ...o, [v.id]: x }))} />
            ))}
          </FieldGroup>
        ) : null}
        <View>
          <QuestionHint
            question={t('Was passiert mit den ausgefallenen Tagen?')}
            answer={t('Vor dem Neustart steht nichts mehr als ausgefallen im Kalender. Was Du geschafft hast, bleibt gefüllt, auch in den Wochen davor.')}
          />
          <View style={styles.next}>
            <QuestionHint
              question={t('Was heißt ruhen?')}
              answer={t('Das Vorhaben verschwindet aus Deinem Tag und zählt nicht als aufgegeben. Beim nächsten Neustart steht es unter „Ruht gerade“, dort schaltest Du es wieder ein.')}
            />
          </View>
        </View>
        {failed ? <Notice variant="warning" message="Neu anfangen ging nicht. Das liegt bei uns, nicht an Dir." /> : null}
      </View>
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  // Zwei Fragen untereinander wie im Chat: kleiner Abstand zwischen eigenen Nachrichten
  next: { marginTop: CHAT_GAP_SAME },
}));
