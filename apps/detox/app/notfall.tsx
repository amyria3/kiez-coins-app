import { useEffect, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { Notice } from '@kiezcoins/ui/components/Content';
import { EMAIL_FIELD, TextField } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

import { Conversation } from '../components/Conversation';
import { ask, checkCode, errorText, registerPush, state, status } from '../lib/notfall';
import { type Plan } from '../lib/plans';
import { releasePlan } from '../lib/release';
import { loadPlans, savePending } from '../lib/store';

/**
 * Notfall (Maria Arkadieff, 2026-12-29): gibt nur die laufende Sperre frei, bis zu ihrem Ende. Mit Vertrauensperson
 * bittet die App sie um Freigabe; antwortet sie nicht, bleibt die Sperre. Ohne sie geht ein Code an die eigene Mail.
 */
export default function Emergency() {
  useLook();
  const goBack = useGoBack();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [trust, setTrust] = useState<boolean | null>(null);
  const [request, setRequest] = useState<{ id: string; via: 'vertrauen' | 'mail' } | null>(null);
  const [answer, setAnswer] = useState<'offen' | 'abgelehnt' | 'abgelaufen' | null>(null);
  const [mail, setMail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    loadPlans().then((list) => setPlan(list.find((p) => p.id === id) ?? null));
    state().then((s) => setTrust(s.vertrauensperson), () => setTrust(false));
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [id]);

  const release = async () => {
    await savePending(null);
    await releasePlan(id);
    Alert.alert(t('Freigegeben'), t('Die Sperre ist bis zu ihrem Ende aufgehoben. Die nächste gilt wieder.'));
    goBack();
  };

  // Mit Vertrauensperson: alle 10 Sekunden nachsehen, ob sie geantwortet hat (Aufrufgrenze, 2026-12-30)
  const watch = (rid: string) => {
    setAnswer('offen');
    timer.current = setInterval(async () => {
      if (AppState.currentState !== 'active') return;
      const s = await status(rid).catch(() => null);
      if (!s || s.status === 'offen') return;
      if (timer.current) clearInterval(timer.current);
      if (s.status === 'frei') release();
      else {
        savePending(null);
        setAnswer(s.status);
      }
    }, 10_000);
  };

  const send = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      const r = await ask(plan.name, trust ? undefined : mail.trim());
      setRequest(r);
      if (r.via === 'vertrauen') {
        await savePending({ request: r.id, plan: plan.id });
        watch(r.id);
        // Damit die Antwort als Mitteilung ankommt, auch wenn Detox zu ist
        registerPush(true).catch(() => false);
      }
    } catch (e) {
      Alert.alert(t('Nicht gesendet'), errorText(e));
    }
    setBusy(false);
  };

  const verify = async () => {
    if (!request) return;
    setBusy(true);
    try {
      if ((await checkCode(request.id, code.trim())).status === 'frei') return release();
    } catch (e) {
      Alert.alert(t('Nicht freigegeben'), errorText(e));
    }
    setBusy(false);
  };

  if (!plan || trust === null) return <SubScreen title="Notfall" navigation="close" onLeadingPress={goBack}>{null}</SubScreen>;

  if (request?.via === 'vertrauen') {
    return (
      <SubScreen title="Notfall" navigation="close" onLeadingPress={goBack}>
        <Notice
          message={
            answer === 'abgelehnt'
              ? t('Deine Vertrauensperson hat abgelehnt. Die Sperre bleibt bis zu ihrem Ende.')
              : answer === 'abgelaufen'
                ? t('Keine Antwort. Die Sperre bleibt bis zu ihrem Ende.')
                : t('Deine Bitte ist bei Deiner Vertrauensperson. Gibt sie frei, hebt Detox die Sperre auf.')
          }
        />
        <Conversation name={t('Deine Vertrauensperson')} />
      </SubScreen>
    );
  }

  if (request?.via === 'mail') {
    return (
      <SubScreen title="Notfall" navigation="close" onLeadingPress={goBack} actions={<Button label="Freigeben" busy={busy} disabled={code.trim().length !== 6} onPress={verify} />}>
        <TextField label="Code aus der Mail" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} textContentType="oneTimeCode" autoComplete="one-time-code" />
        <Notice message={t('Der Code gilt 15 Minuten.')} />
      </SubScreen>
    );
  }

  return (
    <SubScreen
      title="Notfall"
      navigation="close"
      onLeadingPress={goBack}
      actions={<Button label={trust ? 'Vertrauensperson bitten' : 'Code senden'} busy={busy} disabled={!trust && !mail.trim()} onPress={send} />}
    >
      <Notice
        message={
          trust
            ? t('Deine Vertrauensperson bekommt die Bitte, „{plan}“ freizugeben. Gibt sie frei, ist die Sperre bis zu ihrem Ende aufgehoben. Antwortet sie nicht, bleibt die Sperre.', { plan: plan.name })
            : t('Ein Code an Deine Mail gibt „{plan}“ frei, bis zum Ende dieser Sperre.', { plan: plan.name })
        }
      />
      {trust ? null : (
        <>
          <TextField label="Deine Mail" value={mail} onChangeText={setMail} {...EMAIL_FIELD} />
          <Notice variant="warning" message={t('Mit einer Vertrauensperson ist das stärker. Detox speichert Deine Adresse nicht.')} />
        </>
      )}
    </SubScreen>
  );
}
