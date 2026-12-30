import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Animated, Linking, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup, Notice } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup, TextField } from '@kiezcoins/ui/components/Form';
import { NavList, NavRow } from '@kiezcoins/ui/components/Rows';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useReduceMotion } from '@kiezcoins/ui/lib/reduceMotion';
import { useLook } from '@kiezcoins/ui/theme/look';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';

import { AppPicker } from '../components/AppPicker';
import { askNotifications } from '../lib/push';
import { ALL_DAYS, DAY_NAMES, LIMITS, fromMinutes, isRunning, limitLabel, newPlan, planFromLink, problem, toMinutes, type LockMode, type Plan, type PlanLink, type Weekday } from '../lib/plans';
import { applyPlans, forgetPlan, limitReached, rememberSelection, selectionToken } from '../lib/shield';
import { dayTimesFromCalendar, loadDayTimes, loadPlans, loadWarning, savePlans } from '../lib/store';

const MODES: { mode: LockMode; label: string }[] = [
  { mode: 'untilEvening', label: 'bis Feierabend' },
  { mode: 'fromEvening', label: 'ab Feierabend' },
  { mode: 'times', label: 'zu festen Zeiten' },
  { mode: 'always', label: 'immer' },
  { mode: 'limit', label: 'nach Nutzungsdauer' },
];
const TIME = /^([01]?\d|2[0-3]):[0-5]\d$/;

/**
 * „Neue Sperrzeit“ und Bearbeiten: ein Formular für alle Arten zu sperren (Maria Arkadieff, 2026-12-30: „Ja, so“,
 * Bild `2026-12-30_wann-sperren.png`). Bis und ab Feierabend nehmen Tagesbeginn und Feierabend aus „Dein Tag“ im
 * Kalender. Eine laufende Sperrzeit lässt sich nicht lockern (2026-12-29): Speichern und Löschen erst nach dem Ende.
 */
export default function PlanForm() {
  useLook();
  const goBack = useGoBack();
  // Aus dem Kalender: „Bis/Ab Feierabend“ in „Dein Tag“ oder „In dieser Zeit Apps sperren“ an einem Termin
  const { id: idParam, art, name, von, bis, tage } = useLocalSearchParams<{ id?: string } & PlanLink>();
  const [linkedId, setLinkedId] = useState<string | undefined>();
  const id = idParam ?? linkedId;
  const day = loadDayTimes();
  const [all, setAll] = useState<Plan[]>([]);
  const [plan, setPlan] = useState<Plan>(() => newPlan(String(Date.now())));
  const [picking, setPicking] = useState(false);
  const [from, setFrom] = useState('22:00');
  const [to, setTo] = useState('7:00');

  useEffect(() => {
    loadPlans().then((list) => {
      setAll(list);
      const show = (p: Plan) => {
        setPlan(p);
        if (p.from) setFrom(fromMinutes(toMinutes(p.from)));
        if (p.to) setTo(fromMinutes(toMinutes(p.to)));
      };
      const found = idParam ? list.find((p) => p.id === idParam) : undefined;
      if (found) return show(found);
      if (idParam || !art) return;
      const linked = planFromLink({ art, name, von, bis, tage }, String(Date.now()), list);
      if (linked.editing) setLinkedId(linked.plan.id);
      show(linked.plan);
    });
  }, [idParam, art, name, von, bis, tage]);

  const editing = !!id && all.some((p) => p.id === id);
  const stored = all.find((p) => p.id === id);
  const runningNow = !!stored && isRunning(stored, new Date(), day, limitReached(stored));
  const set = (patch: Partial<Plan>) => setPlan((p) => ({ ...p, ...patch }));
  const toggleDay = (d: Weekday) => set({ days: plan.days.includes(d) ? plan.days.filter((x) => x !== d) : [...plan.days, d] });
  const pad = (v: string) => (TIME.test(v) ? v.padStart(5, '0') : undefined);

  // „Speichern“ erst, wenn alles Nötige da ist (Maria Arkadieff, 2026-12-30: „Wenn wir noch nicht einlochen (speichern)
  // können, wozu schon den Button zeigen?“). Bis dahin sagt das Formular unten, was fehlt.
  const next: Plan = { ...plan, name: plan.name.trim(), from: plan.mode === 'times' ? pad(from) : plan.from, to: plan.mode === 'times' ? pad(to) : plan.to };
  const missing = plan.mode === 'times' && (!next.from || !next.to) ? t('Gib Beginn und Ende ein, z. B. 22:00 und 7:00.') : problem(next, day, t, all);
  const saveShown = !missing && !runningNow;

  const save = async () => {
    if (!saveShown) return;
    const list = editing ? all.map((p) => (p.id === next.id ? next : p)) : [...all, next];
    await savePlans(list);
    const warning = await loadWarning();
    applyPlans(list, day, warning);
    // Für die Vorwarnung 5 Minuten vor der Sperre (an, bis man sie ausschaltet)
    if (warning) await askNotifications().catch(() => {});
    goBack();
  };

  const remove = () => {
    if (!stored) return;
    if (runningNow) return Alert.alert(t('Die Sperre läuft gerade'), t('Löschen geht nach dem Ende.'));
    Alert.alert(t('Sperrzeit löschen?'), plan.name, [
      { text: t('Abbrechen'), style: 'cancel' },
      {
        text: t('Löschen'),
        style: 'destructive',
        onPress: async () => {
          forgetPlan(stored, day);
          const list = all.filter((p) => p.id !== stored.id);
          await savePlans(list);
          applyPlans(list, day, await loadWarning());
          goBack();
        },
      },
    ]);
  };

  // Uhrzeiten aus dem Kalender öffnen; ohne Kalender-App sagt die Meldung, woher die Zeiten kommen
  const openDeinTag = () =>
    Linking.openURL('kiezcoinscalendar:///dein-tag').catch(() =>
      Alert.alert(t('Tagesbeginn und Feierabend'), t('Detox übernimmt sie aus „Dein Tag“ in der App KiezCoins Calendar. Ohne die App gelten 8:00 und 21:00.')),
    );

  const evening = plan.mode === 'untilEvening' || plan.mode === 'fromEvening';
  return (
    <SubScreen
      title={editing ? 'Sperrzeit' : 'Neue Sperrzeit'}
      navigation="close"
      onLeadingPress={goBack}
      actions={
        saveShown || editing ? (
          <View style={styles.actions}>
            {saveShown ? (
              <Appear>
                <Button label="Speichern" onPress={save} />
              </Appear>
            ) : null}
            {editing ? <Button label="Löschen" variant="ghost" onPress={remove} /> : null}
          </View>
        ) : undefined
      }
    >
      {runningNow ? <Notice message={t('Diese Sperrzeit läuft gerade. Ändern und Löschen gehen nach dem Ende.')} /> : null}
      <TextField label="Ich will …" required value={plan.name} onChangeText={(name) => set({ name })} placeholder={t('zum Beispiel: weniger Instagram')} />
      <FieldGroup label="Wann sperren?">
        <ChipGroup>
          {MODES.map((m) => (
            <Chip key={m.mode} label={m.label} selected={plan.mode === m.mode} onPress={() => set({ mode: m.mode, days: m.mode === 'times' || m.mode === 'limit' ? (plan.days.length ? plan.days : [...ALL_DAYS]) : plan.days })} />
          ))}
        </ChipGroup>
      </FieldGroup>
      {evening ? (
        <FieldGroup label="Uhrzeiten">
          <NavList>
            <NavRow
              label={plan.mode === 'untilEvening' ? t('Tagesbeginn bis Feierabend') : t('Feierabend bis Tagesbeginn')}
              value={plan.mode === 'untilEvening' ? t('{von} bis {bis}', { von: fromMinutes(toMinutes(day.start)), bis: fromMinutes(toMinutes(day.end)) }) : t('{von} bis {bis}', { von: fromMinutes(toMinutes(day.end)), bis: fromMinutes(toMinutes(day.start)) })}
              note={dayTimesFromCalendar() ? t('aus „Dein Tag“ im Kalender') : t('aus „Dein Tag“, sobald der Kalender sie liefert')}
              onPress={openDeinTag}
            />
          </NavList>
        </FieldGroup>
      ) : null}
      {plan.mode === 'times' ? (
        <FieldGroup label="Uhrzeiten">
          <View style={styles.times}>
            <View style={styles.time}>
              <TextField label="Von" value={from} onChangeText={setFrom} keyboardType="numbers-and-punctuation" maxLength={5} placeholder="22:00" error={TIME.test(from) || !from ? undefined : 'Bitte so: 22:00'} />
            </View>
            <View style={styles.time}>
              <TextField label="Bis" value={to} onChangeText={setTo} keyboardType="numbers-and-punctuation" maxLength={5} placeholder="7:00" error={TIME.test(to) || !to ? undefined : 'Bitte so: 7:00'} />
            </View>
          </View>
        </FieldGroup>
      ) : null}
      {plan.mode === 'limit' ? (
        <FieldGroup label="Höchstens am Tag">
          <ChipGroup>
            {LIMITS.map((m) => (
              <Chip key={m} label={limitLabel(m, t)} noTranslate selected={plan.limitMinutes === m} onPress={() => set({ limitMinutes: m })} />
            ))}
          </ChipGroup>
        </FieldGroup>
      ) : null}
      {plan.mode !== 'always' ? (
        <FieldGroup label="An welchen Tagen?">
          <ChipGroup>
            {ALL_DAYS.map((d) => (
              <Chip key={d} label={DAY_NAMES[d]} selected={plan.days.includes(d)} onPress={() => toggleDay(d)} />
            ))}
          </ChipGroup>
        </FieldGroup>
      ) : null}
      {plan.mode !== 'always' && plan.mode !== 'limit' ? (
        <FieldGroup label="Aufschub auf dem Sperrbildschirm">
          <ChipGroup>
            <Chip label="ohne" selected={plan.delayMinutes === 0} onPress={() => set({ delayMinutes: 0 })} />
            <Chip label="1 Minute" selected={plan.delayMinutes === 1} onPress={() => set({ delayMinutes: 1 })} />
            <Chip label="5 Minuten" selected={plan.delayMinutes === 5} onPress={() => set({ delayMinutes: 5 })} />
          </ChipGroup>
        </FieldGroup>
      ) : null}
      <FieldGroup label="Welche Apps?">
        <NavList>
          <NavRow label={t('Apps wählen')} value={plan.appCount ? (plan.appCount === 1 ? t('1 App') : t('{n} Apps', { n: plan.appCount })) : undefined} onPress={() => (runningNow ? Alert.alert(t('Die Sperre läuft gerade'), t('Ändern geht nach dem Ende.')) : setPicking(true))} />
        </NavList>
      </FieldGroup>
      {missing && !runningNow ? (
        <Text style={styles.missing} accessibilityLiveRegion="polite">
          {missing}
        </Text>
      ) : null}
      {picking ? <AppPicker selection={selectionToken(plan.id)} onChange={(s) => set({ appCount: rememberSelection(plan.id, s) })} onClose={() => setPicking(false)} /> : null}
    </SubScreen>
  );
}

/** Blendet „Speichern“ ein, sobald es erscheint: kurz von unten, mit „Bewegung reduzieren“ ohne Bewegung */
function Appear({ children }: { children: ReactNode }) {
  const reduce = useReduceMotion();
  const shown = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(shown, { toValue: 1, duration: reduce ? 0 : 220, useNativeDriver: true }).start();
  }, [shown, reduce]);
  const lift = shown.interpolate({ inputRange: [0, 1], outputRange: [space[12], 0] });
  return <Animated.View style={{ opacity: shown, transform: [{ translateY: lift }] }}>{children}</Animated.View>;
}

const styles = themed(() =>
  StyleSheet.create({
    actions: { gap: space[2] },
    missing: { ...text.small, color: color.text.secondary },
    times: { flexDirection: 'row', gap: space[4] },
    time: { flex: 1 },
  }),
);
