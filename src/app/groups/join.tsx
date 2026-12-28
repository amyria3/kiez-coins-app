import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { Notice } from '@kiezcoins/ui/components/Content';
import { GroupInviteNotice, useGroupInvite } from '../../components/GroupInvite';
import { TextField } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useAuth } from '../../data/auth';
import { parseInviteCode } from '../../data/groups';
import { rememberInvite } from '../../data/pendingInvite';
import { turnOnGroups } from '../../data/features';
import { myGroupByCode } from '../../data/remote';
import { errorText } from '@kiezcoins/daten/lib/errors';
import { useStore } from '../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { useNudge } from '@kiezcoins/ui/components/Nudge';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `groups/join`: Passcode eingeben.
 * Der Einladungslink öffnet die Seite mit `?code=…`. Ohne Anmeldung merkt sich die App den Code und
 * führt nach dem Onboarding hierher zurück.
 * Ist die Person schon Mitglied, meldet die App das und öffnet die Gruppe (Daria, 25.10.2026).
 */
export default function JoinGroup() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { session } = useAuth();
  const { groupApi, currentUserId, allGroups: groups, mode } = useStore();
  const params = useLocalSearchParams<{ code?: string; beitreten?: string }>();
  const linkCode = parseInviteCode(String(params.code ?? ''));
  const [code, setCode] = useState(linkCode ?? '');
  const [busy, setBusy] = useState(false);
  // Grund, wenn Beitreten nicht geklappt hat, als Meldung unter dem Feld statt in einem Fenster (Daria, 02.12.2026)
  const [failure, setFailure] = useState<string | null>(null);
  // Meldung zur Einladung wie auf der Startseite, nur mit einem Code aus dem Link
  const invite = useGroupInvite(session ? linkCode : null);
  const codeField = useNudge();
  const clean = code.replace(/\s+/g, '').toUpperCase();

  useEffect(() => {
    if (!session && linkCode) rememberInvite(linkCode);
  }, [session, linkCode]);

  // Schon Mitglied: Hinweis und direkt in die Gruppe. Die eigenen Gruppen kennen ihren Code.
  const memberOf = (value: string) => groups.find((g) => g.inviteCode === value);
  const showMember = async (group: { id: string; name: string }) => {
    Alert.alert('Schon dabei', t('Du bist schon Mitglied in „{name}“.', { name: group.name }));
    await turnOnGroups(currentUserId);
    router.replace(`/groups/${group.id}?neu=1`);
  };

  // Link mit Code: gleich beim Öffnen prüfen
  const checked = useRef(false);
  useEffect(() => {
    if (!session || !linkCode || checked.current) return;
    checked.current = true;
    const group = memberOf(linkCode);
    if (group) showMember(group);
    // Nach der Anmeldung über die Startseite gleich beitreten: Die Einladung stand dort schon (Daria, 02.12.2026)
    else if (params.beitreten === '1') join(linkCode);
    else if (mode === 'live') myGroupByCode(linkCode).then((g) => g && showMember(g));
    // Nur einmal beim Öffnen mit Code (checked); die Hilfsfunktionen ändern sich bei jedem Rendern
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, linkCode]);

  // Ohne Anmeldung: Startseite mit der Meldung zur Einladung (Daria, 02.12.2026)
  if (!session) {
    const raw = String(params.code ?? '').trim();
    return <Redirect href={raw ? `/onboarding/welcome?einladung=${encodeURIComponent(linkCode ?? raw)}` : '/onboarding/welcome'} />;
  }

  // Eingefügter Link oder ganze Nachricht: nur den Code übernehmen
  const change = (value: string) => setCode(parseInviteCode(value) ?? value.slice(0, 8));

  const paste = async () => {
    const text = await Clipboard.getStringAsync().catch(() => '');
    const found = parseInviteCode(text);
    if (found) setCode(found);
    else codeField.nudge('In der Zwischenablage steht kein Passcode.');
  };

  async function join(value: string = clean) {
    const already = memberOf(value);
    if (already) return showMember(already);
    setBusy(true);
    setFailure(null);
    try {
      // Gruppen sieht nur, wer Mitglied ist. Findet die Abfrage die Gruppe, ist die Person schon drin.
      // Das greift auch, wenn die Gruppen nach der Anmeldung noch nicht geladen sind.
      const mine = mode === 'live' ? await myGroupByCode(value) : null;
      if (mine) return showMember(mine);
      const id = await groupApi.join(value);
      // Nach dem Beitritt ist der Modus Gruppe an, auch wenn er vorher verborgen war (Daria, 07.11.2026)
      await turnOnGroups(currentUserId);
      router.replace(`/groups/${id}?neu=1&beigetreten=1`);
    } catch (error) {
      setFailure(t('Beitreten hat nicht geklappt: {grund}', { grund: errorText(error) }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SubScreen
      title="Gruppe beitreten"
      navigation="back"
      onLeadingPress={() => (goBack())}
      actions={<Button busy={busy} label={busy ? 'Beitritt läuft …' : 'Beitreten'} onPress={() => join()} disabled={busy || clean.length !== 6} whyDisabled={() => !busy && codeField.nudge('Der Passcode hat 6 Zeichen.')} />}
    >
      {failure ? <Notice variant="warning" message={failure} /> : <GroupInviteNotice preview={invite} where="join" />}
      <TextField
        label="Passcode" required
        nudge={codeField}
        helperText="6 Zeichen. Du kannst auch den ganzen Link oder die Nachricht einfügen."
        value={code}
        onChangeText={(value) => {
          setFailure(null);
          change(value);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        autoFocus={!linkCode}
      />
      <Button label="Aus Zwischenablage einfügen" variant="secondary" onPress={paste} />
    </SubScreen>
  );
}
