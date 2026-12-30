import { useEffect, useRef, useState } from 'react';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import { loadOwnHandle } from '@kiezcoins/daten/data/groupCalendar';
import { groupInvitePreview, parseInviteCode, type GroupInvitePreview } from '@kiezcoins/daten/data/groupInvite';
import { inviteNotice } from '@kiezcoins/daten/data/inviteNotice';
import { saveHandle } from '@kiezcoins/daten/data/handle';
import { isStrangerHandle } from '@kiezcoins/daten/data/strangerHandle';
import { errorText } from '@kiezcoins/daten/lib/errors';
import { useSession } from '@kiezcoins/daten/lib/session';
import { groupActions } from '@kiezcoins/posts/data/remote/write';
import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { Notice } from '@kiezcoins/ui/components/Content';
import { TextField } from '@kiezcoins/ui/components/Form';
import { useNudge } from '@kiezcoins/ui/components/Nudge';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { calendarGroupsChanged } from '../lib/account';
import { rememberCalendarInvite } from '../lib/pendingInvite';

/** Mitglieder je Gruppe, wie `MAX_MEMBERS` in KiezCoins und `group_max_members()` in der Datenbank */
const MAX_MEMBERS = 27;

/**
 * „Kalender beitreten“ (Maria Arkadieff, 2026-12-30: Wer aus dem Kalender eingeladen wird, landet im Kalender). Der
 * Einladungslink aus dem Kalender öffnet diese Seite mit `?code=…`, ohne Link tippt man hier den Passcode ein
 * („Deine Kalender“). Dahinter steht dieselbe Gruppe und derselbe Beitritt wie in KiezCoins (`join_group`): Links aus
 * KiezCoins führen weiter dorthin.
 * - Ohne Anmeldung: Was der Link verrät (`group_invite_preview`), darunter „Anmelden und beitreten“. Die App merkt sich
 *   den Code; nach der Anmeldung kommt sie mit `beitreten=1` zurück und tritt von selbst bei.
 * - Fehlt der Name, den die anderen sehen (Deckname, Pflicht in einer Gruppe), fragt die Seite danach wie „Kalender teilen“.
 * - Danach geht es zur Seite des Kalenders mit Bestätigung und „Was … von Deinem Kalender sieht“.
 */
export default function JoinCalendar() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const { session, loading } = useSession();
  const me = session?.user.id;
  const params = useLocalSearchParams<{ code?: string; beitreten?: string }>();
  const linkCode = parseInviteCode(String(params.code ?? ''));
  const [code, setCode] = useState(linkCode ?? '');
  const [preview, setPreview] = useState<GroupInvitePreview | null>(null);
  const [askName, setAskName] = useState<boolean | null>(null);
  const [ownName, setOwnName] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [nameFailure, setNameFailure] = useState<string | null>(null);
  const codeField = useNudge();
  const ownField = useNudge();
  const autoJoined = useRef(false);

  // Was der Link verrät, auch ohne Anmeldung. Nur für den Code aus dem Link; ein getippter Code zählt erst beim Beitreten.
  useEffect(() => {
    if (!linkCode) return;
    let live = true;
    void groupInvitePreview(linkCode).then((p) => live && setPreview(p));
    return () => {
      live = false;
    };
  }, [linkCode]);

  useEffect(() => {
    if (!me) return;
    void loadOwnHandle(me).then((h) => setAskName(!h || isStrangerHandle(h)), () => setAskName(true));
  }, [me]);

  const notice = preview ? inviteNotice(preview, 'join', MAX_MEMBERS, 'calendar') : null;
  // Ohne Anmeldung: dieselbe Meldung mit dem nächsten Schritt („Nach der Anmeldung trittst Du … bei“)
  const welcome = preview ? inviteNotice(preview, 'welcome', MAX_MEMBERS, 'calendar') : null;
  const parsed = parseInviteCode(code);
  const ready = !!parsed && (!askName || !!ownName.trim()) && notice?.usable !== false;

  const join = async () => {
    if (!me || !parsed) return;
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
      const id = await groupActions.join(parsed);
      calendarGroupsChanged();
      // Schon dabei: ohne Bestätigung zur Seite des Kalenders
      router.replace(preview?.state === 'found' && preview.member ? `/gruppe?id=${id}` : `/gruppe?id=${id}&beigetreten=1`);
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  // Zurück von der Anmeldung: von selbst beitreten, sobald feststeht, dass kein Name fehlt
  useEffect(() => {
    if (autoJoined.current || params.beitreten !== '1' || !me || askName !== false || !parsed) return;
    if (linkCode && !preview) return;
    if (notice && !notice.usable) return;
    autoJoined.current = true;
    void join();
    // join liest den aktuellen Stand; nur diese Bedingungen sollen den Beitritt auslösen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.beitreten, me, askName, parsed, preview]);

  if (loading) return null;
  if (!session && !linkCode) return <Redirect href="/willkommen" />;

  if (!session) {
    return (
      <SubScreen
        title="Kalender beitreten"
        navigation="back"
        onLeadingPress={() => router.replace('/willkommen')}
        backLabel=""
        column={DESKTOP_MENU_WIDTH}
        actions={
          <Button
            label="Anmelden und beitreten"
            icon="this-way"
            disabled={welcome?.usable === false}
            onPress={() => {
              void rememberCalendarInvite(linkCode ?? '').then(() => router.push('/anmelden'));
            }}
          />
        }
      >
        {welcome ? <Notice variant={welcome.variant} message={t(welcome.text, welcome.params)} /> : null}
      </SubScreen>
    );
  }

  return (
    <SubScreen
      title="Kalender beitreten"
      navigation="back"
      onLeadingPress={goBack}
      backLabel="Zurück zu Deinen Kalendern"
      column={DESKTOP_MENU_WIDTH}
      actions={
        <Button
          busy={busy}
          label={busy ? 'Tritt bei …' : 'Beitreten'}
          onPress={join}
          disabled={busy || askName === null || !ready}
          whyDisabled={() => {
            if (busy) return;
            if (!parsed) codeField.nudge('Gib den Passcode ein, den Du bekommen hast.');
            else if (askName && !ownName.trim()) ownField.nudge('Sag, wie die anderen Dich sehen.');
          }}
        />
      }
    >
      {notice ? <Notice variant={notice.variant} message={t(notice.text, notice.params)} /> : null}
      {linkCode ? null : (
        <TextField
          label="Passcode"
          required
          nudge={codeField}
          helperText="Sechs Zeichen. Du kannst auch den ganzen Einladungslink einfügen."
          error={failure ?? undefined}
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoCorrect={false}
          autoFocus
        />
      )}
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
      {linkCode && failure ? <Notice variant="warning" message={failure} /> : null}
    </SubScreen>
  );
}
