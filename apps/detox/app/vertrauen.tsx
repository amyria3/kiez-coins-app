import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup, Notice, QuestionHint, SectionLabel } from '@kiezcoins/ui/components/Content';
import { TextField } from '@kiezcoins/ui/components/Form';
import { InviteQr } from '@kiezcoins/ui/components/InviteQr';
import { NavList, NavRow } from '@kiezcoins/ui/components/Rows';
import { SetupSteps } from '@kiezcoins/ui/components/SetupSteps';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

import { shareText } from '@kiezcoins/ui/lib/share';

import { Conversation } from '../components/Conversation';
import { accept, errorText, invite, inviteLink, inviteMessage, registerPush, removeTrust, state, type Person } from '../lib/notfall';
import { isRunning } from '../lib/plans';
import { limitReached } from '../lib/shield';
import { loadDayTimes, loadPlans } from '../lib/store';

/**
 * Vertrauensperson (Maria Arkadieff, 2026-12-29): freiwillig, hat Detox selbst und gibt dort im Notfall frei. Gekoppelt
 * wird per QR-Code oder per Link über das Teilen-Menü (Maria, 2026-12-30), einmal nutzbar, 7 Tage gültig. Ohne Vertrauensperson geht der Notfall per Code an
 * die eigene Mail, das ist schwächer, und das sagt diese Seite.
 */
export default function Trust() {
  useLook();
  const goBack = useGoBack();
  const router = useRouter();
  const { t: token } = useLocalSearchParams<{ t?: string }>();
  const [info, setInfo] = useState<{ vertrauensperson: boolean; vertraut: Person[] } | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    state().then(setInfo, () => setInfo({ vertrauensperson: false, vertraut: [] }));
  }, []);
  useFocusEffect(load);

  const showCode = async () => {
    setBusy(true);
    try {
      setCode((await invite(name.trim())).token);
    } catch (e) {
      Alert.alert(t('Keine Einladung'), errorText(e));
    }
    setBusy(false);
  };

  const confirm = async () => {
    if (!token) return;
    setBusy(true);
    try {
      await accept(token);
      // Ohne Mitteilungen erfährt die Vertrauensperson nichts von einer Bitte
      await registerPush(true).catch(() => false);
      router.replace('/freigaben');
    } catch (e) {
      Alert.alert(t('Nicht gekoppelt'), errorText(e));
    }
    setBusy(false);
  };

  const remove = async () => {
    const day = loadDayTimes();
    const plans = await loadPlans();
    if (plans.some((p) => isRunning(p, new Date(), day, limitReached(p)))) {
      return Alert.alert(t('Eine Sperre läuft gerade'), t('Entfernen geht nach dem Ende.'));
    }
    Alert.alert(t('Vertrauensperson entfernen?'), t('Dann geht der Notfall nur noch mit einem Code an Deine Mail.'), [
      { text: t('Abbrechen'), style: 'cancel' },
      { text: t('Entfernen'), style: 'destructive', onPress: () => removeTrust().then(load, (e) => Alert.alert(t('Nicht entfernt'), errorText(e))) },
    ]);
  };

  // Die Vertrauensperson hat den QR-Code gescannt
  if (token) {
    return (
      <SubScreen title="Vertrauensperson" navigation="close" onLeadingPress={goBack} actions={<Button label="Ich bin Vertrauensperson" busy={busy} onPress={confirm} />}>
        <Notice message={t('Jemand möchte Apps zu bestimmten Zeiten sperren und bittet Dich um Hilfe. Im absoluten Notfall kommt bei Dir eine Bitte an, die laufende Sperre freizugeben. Du entscheidest.')} />
        <Notice message={t('Erlaube danach Mitteilungen, damit Dich eine Bitte erreicht.')} />
      </SubScreen>
    );
  }

  const has = !!info?.vertrauensperson;
  const action = has ? undefined : code ? (
    <Button label="Fertig" onPress={() => { setCode(null); load(); }} />
  ) : (
    <Button label="Einladen" busy={busy} onPress={showCode} />
  );
  return (
    <SubScreen title="Vertrauensperson" navigation="back" onLeadingPress={goBack} backLabel="Zurück zu Deinen Sperrzeiten" actions={action}>
      {has ? (
        <>
          <Notice message={t('Deine Vertrauensperson ist gekoppelt. Im Notfall bittest Du sie um Freigabe, sie entscheidet auf ihrem iPhone.')} />
          <Conversation name={t('Deine Vertrauensperson')} />
          <Button label="Vertrauensperson entfernen" variant="ghost" onPress={remove} />
        </>
      ) : code ? (
        <>
          <Button label="Einladung teilen" variant="secondary" icon="friends" onPress={() => shareText(inviteMessage(code))} />
          <SectionLabel>{t('Oder QR-Code scannen lassen')}</SectionLabel>
          <InviteQr value={inviteLink(code)} label={t('QR-Code für Deine Vertrauensperson')} />
          <Notice message={t('Ist Deine Vertrauensperson bei Dir, scannt sie den QR-Code mit der Kamera ihres iPhones.')} />
          <QuestionHint question={t('Muss die andere Person die App herunterladen?')} answer={t('Ja, sie braucht KiezCoins Digital Detox auf ihrem iPhone. Dort kommt Deine Bitte an, und dort gibt sie frei.')} />
          <QuestionHint question={t('Wie lange gilt die Einladung?')} answer={t('7 Tage. Annehmen lässt sie sich nur einmal, danach braucht es eine neue Einladung.')} />
        </>
      ) : (
        <>
          <SetupSteps
            question={t('Wer gibt im Notfall frei?')}
            intro={t('Eine Person, der Du vertraust. Sie hat Detox auf ihrem iPhone und gibt eine laufende Sperre im absoluten Notfall frei.')}
            steps={[t('Schreib Deinen Namen, so sieht sie Deine Bitte.'), t('Zeig ihr den QR-Code oder schick ihr die Einladung als Link.')]}
          />
          <TextField label="Dein Name für sie" value={name} onChangeText={setName} maxLength={40} placeholder={t('zum Beispiel Dein Vorname')} />
          <Notice variant="warning" message={t('Ohne Vertrauensperson geht der Notfall mit einem Code an Deine eigene Mail. Das ist schwächer, denn Du gibst Dich damit selbst frei.')} />
        </>
      )}
      {info?.vertraut.length ? (
        <FieldGroup label="Du bist Vertrauensperson">
          <NavList>
            <NavRow label={t('Bitten und Nachrichten')} value={info.vertraut.map((p) => p.name).filter(Boolean).join(', ') || undefined} onPress={() => router.push('/freigaben')} />
          </NavList>
        </FieldGroup>
      ) : null}
    </SubScreen>
  );
}
