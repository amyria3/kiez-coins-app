import { useEffect, useState } from 'react';
import { Redirect, useRouter } from 'expo-router';

import { createSharedCalendar, loadOwnHandle } from '@kiezcoins/daten/data/groupCalendar';
import { saveHandle } from '@kiezcoins/daten/data/handle';
import { isStrangerHandle } from '@kiezcoins/daten/data/strangerHandle';
import { errorText } from '@kiezcoins/daten/lib/errors';
import { useSession } from '@kiezcoins/daten/lib/session';
import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { QuestionHint } from '@kiezcoins/ui/components/Content';
import { TextField } from '@kiezcoins/ui/components/Form';
import { useNudge } from '@kiezcoins/ui/components/Nudge';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { calendarGroupsChanged } from '../lib/account';

/** Mitglieder je Gruppe, wie `MAX_MEMBERS` in KiezCoins und `group_max_members()` in der Datenbank */
const MAX_MEMBERS = 27;

/**
 * „Kalender teilen“ (Blatt E): legt einen gemeinsamen Kalender an, ohne Umweg über KiezCoins. Dahinter steht eine
 * Gruppe wie in KiezCoins (`groups/new`, gleicher Aufbau und gleiche Grenzen), ihr Kalender ist gleich an. Danach
 * geht es zur Seite des Kalenders, dort stehen Einladen und „Was … von Deinem Kalender sieht“.
 * Eine Gruppe verlangt einen Decknamen. Fehlt er (Konto mit E-Mail aus dem Kalender) oder ist es noch der vergebene
 * „Stranger-…“, fragt die Seite nach dem Namen, den die anderen sehen.
 */
export default function ShareCalendar() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { session, loading } = useSession();
  const me = session?.user.id;
  const [name, setName] = useState('');
  const [ownName, setOwnName] = useState('');
  const [askName, setAskName] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [nameFailure, setNameFailure] = useState<string | null>(null);
  const nameField = useNudge();
  const ownField = useNudge();

  useEffect(() => {
    if (!me) return;
    void loadOwnHandle(me).then((h) => setAskName(!h || isStrangerHandle(h)), () => setAskName(true));
  }, [me]);

  if (loading) return null;
  if (!session || !me) return <Redirect href="/willkommen" />;

  const ready = !!name.trim() && (!askName || !!ownName.trim());
  const create = async () => {
    setBusy(true);
    setFailure(null);
    setNameFailure(null);
    try {
      if (askName) {
        const problem = await saveHandle(me, ownName);
        if (problem) {
          setNameFailure(problem);
          return;
        }
        setAskName(false);
      }
      const id = await createSharedCalendar(name);
      calendarGroupsChanged();
      router.replace(`/gruppe?id=${id}&neu=1`);
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SubScreen
      title="Kalender teilen"
      navigation="back"
      onLeadingPress={goBack}
      backLabel="Zurück zu Deinen Kalendern"
      column={DESKTOP_MENU_WIDTH}
      actions={
        <Button
          busy={busy}
          label={busy ? 'Wird angelegt …' : 'Kalender anlegen'}
          onPress={create}
          disabled={busy || askName === null || !ready}
          whyDisabled={() => {
            if (busy) return;
            if (!name.trim()) nameField.nudge('Gib dem Kalender einen Namen.');
            else if (askName && !ownName.trim()) ownField.nudge('Sag, wie die anderen Dich sehen.');
          }}
        />
      }
    >
      <TextField
        label="Name des Kalenders"
        required
        nudge={nameField}
        helperText="Zum Beispiel „Familie“ oder „Mia und ich“. Max. 40 Zeichen."
        error={failure ?? undefined}
        value={name}
        onChangeText={setName}
        maxLength={40}
        autoFocus
      />
      {askName ? (
        <TextField
          label="Dein Name"
          required
          nudge={ownField}
          helperText="So sehen Dich die anderen im Kalender. Max. 30 Zeichen."
          error={nameFailure ?? undefined}
          value={ownName}
          onChangeText={setOwnName}
          maxLength={30}
          autoComplete="nickname"
        />
      ) : null}
      <QuestionHint
        question="Wie kommen andere in den Kalender?"
        answer={t(
          'Mit einem Einladungslink oder einem Passcode. Beides erstellt die App für Dich, gleich auf der nächsten Seite. So können {anzahl} weitere Menschen dazukommen.',
          { anzahl: MAX_MEMBERS - 1 },
        )}
      />
      <QuestionHint
        question="Was sehen die anderen von meinem Kalender?"
        answer="Erst einmal nichts. Das legst Du auf der nächsten Seite fest: nichts, nur wann Du Zeit hast, oder alle Termine mit Titel."
      />
    </SubScreen>
  );
}
