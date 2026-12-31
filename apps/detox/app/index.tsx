import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';

import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, KaterCard, Notice } from '@kiezcoins/ui/components/Content';
import { SwitchRow } from '@kiezcoins/ui/components/Form';
import { PageHead, SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useLook } from '@kiezcoins/ui/theme/look';

import { describe, fromMinutes, isRunning, length, nextMidnight, window, type Plan } from '../lib/plans';
import { accessStatus, applyPlans, available, limitReached } from '../lib/shield';
import { knownDevice, state } from '../lib/notfall';
import { askNotifications } from '../lib/push';
import { settlePending } from '../lib/release';
import { loadDayTimes, loadPlans, loadWarning, savePlans, saveWarning } from '../lib/store';

/**
 * „Deine Sperrzeiten“ (Mockups abgenommen 2026-12-28 und 2026-12-30): je Sperrzeit ein Schalter, darunter der kleine
 * Chat „Helft mir, meinen Plan durchzuhalten!“ mit den Worten des Katers in Marias Wortlaut (2026-12-29, nicht ändern).
 */
export default function Plans() {
  useLook();
  const router = useRouter();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [warning, setWarning] = useState(true);
  const [trusted, setTrusted] = useState(false);
  const day = loadDayTimes();

  const load = useCallback(() => {
    // Erst eine offene Bitte an die Vertrauensperson nachsehen, dann die Sperrzeiten laden
    settlePending()
      .catch(() => null)
      .then((answer) => {
        if (answer === 'frei') Alert.alert(t('Freigegeben'), t('Die Sperre ist bis zu ihrem Ende aufgehoben. Die nächste gilt wieder.'));
        if (answer === 'abgelehnt') Alert.alert(t('Abgelehnt'), t('Deine Vertrauensperson hat abgelehnt. Die Sperre bleibt bis zu ihrem Ende.'));
        return Promise.all([loadPlans(), loadWarning()]);
      })
      .then(([p, w]) => {
      setPlans(p);
      setWarning(w);
      applyPlans(p, loadDayTimes(), w);
      });
    // Ohne Netz bleibt die Antwort einfach ungesendet
    knownDevice()
      .then((known) => (known ? state() : null))
      .then((s) => setTrusted(!!s?.vertrauensperson), () => {});
  }, []);
  useFocusEffect(load);

  if (available && accessStatus() !== 'approved') return <Redirect href="/einrichten" />;

  const save = async (next: Plan[], warn = warning) => {
    setPlans(next);
    await savePlans(next);
    applyPlans(next, day, warn);
  };

  const running = (p: Plan) => isRunning(p, new Date(), day, limitReached(p));
  const untilText = (p: Plan) => {
    if (p.mode === 'always') return t('Sie gilt, bis Du sie ausschaltest. Das Ausschalten wirkt ab 0:00.');
    if (p.mode === 'limit') return t('Deine Zeit für heute ist um. Ab 0:00 geht es wieder.');
    const w = window(p, day);
    return t('Sie läuft bis {bis}. Danach lässt sie sich ausschalten.', { bis: fromMinutes(w ? w.from + length(w) : 0) });
  };

  // Lampe unter dem Namen, solange die Sperre läuft
  const runningLabel = (p: Plan) => {
    if (p.mode === 'always') return p.on ? t('gesperrt') : t('gesperrt bis 0:00');
    if (p.mode === 'limit') return t('gesperrt bis 0:00');
    const w = window(p, day);
    return t('gesperrt bis {bis}', { bis: fromMinutes(w ? w.from + length(w) : 0) });
  };

  const toggle = (p: Plan, on: boolean) => {
    if (!plans) return;
    if (!on && running(p))
      return Alert.alert(t('Die Sperre läuft gerade'), untilText(p), [
        { text: t('Schließen'), style: 'cancel' },
        { text: t('Notfall'), onPress: () => router.push({ pathname: '/notfall', params: { id: p.id } }) },
      ]);
    if (on) return save(plans.map((o) => (o.id === p.id ? { ...o, on: true, offFrom: undefined } : o)));
    if (p.mode === 'always') {
      const offFrom = nextMidnight(new Date()).toISOString();
      // Im Notfall freigegeben: Die Apps sind schon frei, also ohne die Warnung (Simulator, 2026-12-30)
      if (p.releasedUntil && new Date() < new Date(p.releasedUntil)) return save(plans.map((o) => (o.id === p.id ? { ...o, on: false, offFrom } : o)));
      // „Immer“ wirkt erst ab dem nächsten 0:00 (Vorschlag 2026-12-29, bestätigt 2026-12-30)
      Alert.alert(t('Ab 0:00 aus?'), t('Bis dahin bleiben die Apps gesperrt.'), [
        { text: t('Abbrechen'), style: 'cancel' },
        { text: t('Ab 0:00 aus'), onPress: () => save(plans.map((o) => (o.id === p.id ? { ...o, on: false, offFrom } : o))) },
      ]);
      return;
    }
    save(plans.map((o) => (o.id === p.id ? { ...o, on: false } : o)));
  };

  const toggleWarning = () => {
    const next = !warning;
    setWarning(next);
    saveWarning(next);
    if (next) askNotifications().catch(() => {});
    if (plans) applyPlans(plans, day, next);
  };

  return (
    <SubScreen
      ownHead
      title="Deine Sperrzeiten"
      navigation="back"
      onLeadingPress={() => {}}
      header={<View style={{ height: 44 }} />}
      actions={<Button label="Neue Sperrzeit" icon="plus" onPress={() => router.push('/sperrzeit')} />}
    >
      <PageHead title={t('Deine Sperrzeiten')} />
      {plans && plans.length === 0 ? <Notice message={t('Noch keine Sperrzeit. Mit „Neue Sperrzeit“ legst Du die erste an.')} /> : null}
      <View>
        {(plans ?? []).map((p) => {
          const now = running(p);
          return (
            <SwitchRow
              key={p.id}
              label={p.name}
              noTranslate
              description={describe(p, t)}
              value={p.on}
              onValueChange={(v) => toggle(p, v)}
              lamp={now ? { lit: true, label: runningLabel(p) } : undefined}
              onLabelPress={() => router.push({ pathname: '/sperrzeit', params: { id: p.id } })}
            />
          );
        })}
      </View>
      <View>
        <ChatReply label={t('Helft mir, meinen Plan durchzuhalten!')} sent onPress={() => {}} />
        <View style={{ marginTop: CHAT_GAP_CHANGE }}>
          <KaterCard
            then={[
              'Und das sind Ideen, wie wir das gemeinsam erreichen könnten:',
              'Vertrauensperson einladen, die Deinen Zugang freischalten müsste.',
              'Wir gehen nicht! (Löschen der App erschweren)',
              'Wir erinnern Dich 5 Minuten vor dem Beginn einer Sperre, damit Du Dich darauf mental vorbereiten kannst.',
            ]}
          >
            Die Leute, die diese App für Dich gebaut haben, wollen Dich dabei unterstützen, toxische digitale Muster zu durchbrechen.
          </KaterCard>
        </View>
        <View style={{ marginTop: CHAT_GAP_CHANGE, gap: CHAT_GAP_SAME }}>
          <ChatReply label={t('Vertrauenspersonen')} sent={trusted} toggle onPress={() => router.push('/vertrauen')} />
          <ChatReply label={t('Löschen der App erschweren')} sent={false} onPress={() => router.push('/loeschen-erschweren')} />
          <ChatReply label={t('Vorwarnung 5 Minuten vor der Sperre')} sent={warning} toggle onPress={toggleWarning} />
        </View>
      </View>
    </SubScreen>
  );
}
