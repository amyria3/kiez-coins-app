import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';

import { DAY_TIMES, type DayTimes } from '@kiezcoins/daten/data/dayRows';
import { loadDayTimes, saveDayTimes } from '@kiezcoins/daten/data/dayTimes';
import { capitalize } from '@kiezcoins/daten/data/reminderDates';
import { loadReminders, saveFits, TIME, type Reminder } from '@kiezcoins/daten/data/reminders';
import { useSession } from '@kiezcoins/daten/lib/session';
import { alertChoiceNotSaved } from '@kiezcoins/daten/lib/errors';
import { t } from '@kiezcoins/sprache/texts';
import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { TextField, Toggle } from '@kiezcoins/ui/components/Form';
import { NavList, NavRow } from '@kiezcoins/ui/components/Rows';
import type { SaveState } from '@kiezcoins/ui/components/SaveMark';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { shareDayTimes } from '../modules/detox-share';

import { DETOX_SHOWN, openDetox, shortTime } from '../lib/detoxLink';

const hhmm = (v: string) => v.trim().padStart(5, '0');

/**
 * Dein Tag (Blatt M, Maria Arkadieff, 2026-12-28: „Ja passt“): Tagesbeginn und Feierabend, dazu je Eintrag ohne
 * Uhrzeit „passt auch früh“ und „passt auch spät“. Gespeichert wird beim Verlassen des Felds und beim Umschalten.
 */
export default function DeinTag() {
  useLook();
  const goBack = useGoBack();
  const { loading, session } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  return (
    <SubScreen title="Dein Tag" navigation="back" onLeadingPress={goBack} backLabel="Zurück zu Deinem Konto" column={DESKTOP_MENU_WIDTH}>
      <Settings />
    </SubScreen>
  );
}

function Settings() {
  const [times, setTimes] = useState<DayTimes>(DAY_TIMES);
  const [start, setStart] = useState(DAY_TIMES.start);
  const [end, setEnd] = useState(DAY_TIMES.end);
  const [saveState, setSaveState] = useState<SaveState>();
  const [list, setList] = useState<Reminder[] | null>(null);

  useEffect(() => {
    loadDayTimes().then((v) => {
      setTimes(v);
      setStart(v.start);
      setEnd(v.end);
    });
    loadReminders().then((all) => setList((all ?? []).filter((r) => !r.atTime && !r.untilTime && !r.stackId)));
  }, []);

  const startOk = TIME.test(start.trim());
  const endOk = TIME.test(end.trim());
  const order = startOk && endOk && hhmm(start) < hhmm(end);
  const save = useCallback(() => {
    if (!order) return;
    const next = { start: hhmm(start), end: hhmm(end) };
    if (next.start === times.start && next.end === times.end) return;
    setSaveState('saving');
    saveDayTimes(next).then((ok) => {
      if (ok) {
        setTimes(next);
        shareDayTimes(next);
        setSaveState('saved');
      } else {
        setSaveState(undefined);
        Alert.alert(t('Hat nicht geklappt'), t('Die Uhrzeiten sind nicht gespeichert. Es gelten weiter {start} und {end}.', { start: times.start, end: times.end }));
      }
    });
  }, [order, start, end, times]);

  const toggle = (r: Reminder, which: 'early' | 'late', value: boolean) => {
    const patch = which === 'early' ? { fitsEarly: value || undefined } : { fitsLate: value || undefined };
    setList((l) => l?.map((x) => (x.id === r.id ? { ...x, ...patch } : x)) ?? l);
    saveFits(r.id, { [which]: value }).then((ok) => {
      if (ok) return;
      setList((l) => l?.map((x) => (x.id === r.id ? r : x)) ?? l);
      alertChoiceNotSaved();
    });
  };

  return (
    <View style={styles.all}>
      <Text style={styles.intro}>
        {t('Vor dem Tagesbeginn und nach dem Feierabend hast Du frei. Was dann noch offen ist, steht unter „Ab {start}“ oder „Morgen zu tun“. Was eine Frist hat oder auch früh oder spät passt, bleibt im Tag.', { start: times.start })}
      </Text>
      <FieldGroup label="Uhrzeiten" saveState={saveState}>
        <View style={styles.times}>
          <View style={styles.time}>
            <TextField
              label="Tagesbeginn"
              placeholder="Format 8:00"
              value={start}
              onChangeText={setStart}
              onBlur={save}
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              error={startOk || !start.trim() ? undefined : 'Bitte so: 8:00'}
            />
          </View>
          <View style={styles.time}>
            <TextField
              label="Feierabend ab"
              placeholder="Format 21:00"
              value={end}
              onChangeText={setEnd}
              onBlur={save}
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              error={!endOk && end.trim() ? 'Bitte so: 21:00' : startOk && endOk && !order ? 'Feierabend kommt nach dem Tagesbeginn' : undefined}
            />
          </View>
        </View>
      </FieldGroup>
      {/* Apps vor und nach dem Feierabend sperren (Maria Arkadieff, 2026-12-29: „Klasse!“): öffnet Digital Detox mit der
          Sperrzeit dieser Art, ohne die App den App Store. Wie viele Apps gesperrt sind, weiß nur Digital Detox. */}
      {DETOX_SHOWN ? (
        <FieldGroup label="Apps sperren">
          <NavList>
            <NavRow
              label="Bis Feierabend"
              note={t('{from} bis {to}', { from: shortTime(times.start), to: shortTime(times.end) })}
              onPress={() => openDetox({ art: 'untilEvening' })}
            />
            <NavRow
              label="Ab Feierabend"
              note={t('{from} bis {to}', { from: shortTime(times.end), to: shortTime(times.start) })}
              onPress={() => openDetox({ art: 'fromEvening' })}
            />
          </NavList>
        </FieldGroup>
      ) : null}
      {list && list.length ? (
        <View>
          <View style={styles.head}>
            <Text style={[styles.grow, styles.colHead]}>Passt auch …</Text>
            <Text style={[styles.col, styles.colHead]}>früh</Text>
            <Text style={[styles.col, styles.colHead]}>spät</Text>
          </View>
          {list.map((r) => (
            <View key={r.id} style={styles.row}>
              <Text noTranslate numberOfLines={2} style={[styles.grow, styles.name]}>
                {capitalize(r.want)}
              </Text>
              <View style={styles.col}>
                <Toggle label={t('{name}: passt auch früh', { name: r.want })} value={!!r.fitsEarly} onValueChange={(v) => toggle(r, 'early', v)} />
              </View>
              <View style={styles.col}>
                <Toggle label={t('{name}: passt auch spät', { name: r.want })} value={!!r.fitsLate} onValueChange={(v) => toggle(r, 'late', v)} />
              </View>
            </View>
          ))}
        </View>
      ) : list ? (
        <Text style={styles.intro}>Sobald Du Aufgaben oder Habits ohne Uhrzeit hast, kannst Du hier sagen, was auch früh oder spät passt.</Text>
      ) : null}
    </View>
  );
}

const COL = 64;

const styles = themed(() =>
  StyleSheet.create({
    all: { gap: space[32] },
    intro: { ...text.body, color: color.text.secondary },
    times: { flexDirection: 'row', gap: space[12] },
    time: { flex: 1 },
    head: { flexDirection: 'row', alignItems: 'flex-end', paddingBottom: space[8], borderBottomWidth: 1, borderBottomColor: color.line.hairline },
    colHead: { ...text.small, color: color.text.secondary },
    row: { flexDirection: 'row', alignItems: 'center', paddingVertical: space[8], borderBottomWidth: 1, borderBottomColor: color.line.hairline },
    grow: { flex: 1, minWidth: 0 },
    name: { ...text.bodyLarge, color: color.text.primary },
    col: { width: COL, alignItems: 'center', textAlign: 'center' },
  }),
);
