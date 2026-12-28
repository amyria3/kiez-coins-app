import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { canShare, useShareChallenge } from '../../../data/shareChallenge';
import { Text } from '@kiezcoins/ui/components/T';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { AuthorRow } from '../../../components/AuthorRow';
import { DeadlineBadge, DoneReward, StatusBadge } from '../../../components/Badges';
import { CoinsIcon, LivingCrystal } from '@kiezcoins/ui/components/icons/Brand';
import { FloatingMenu, type Rect } from '@kiezcoins/ui/components/FloatingMenu';
import { ActionItems, resolveActions } from '@kiezcoins/ui/components/ActionMenu';
import { postMenu } from '@kiezcoins/ui/lib/actions';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { iconEdge } from '@kiezcoins/ui/components/icons/Icon';
import { Button } from '@kiezcoins/ui/components/Button';
import { CommentSection } from '../../../components/Comments';
import { CHAT_GAP_SAME, Explanation, InfoRow, KaterCard, Notice, QuestionHint, OperationTag } from '@kiezcoins/ui/components/Content';
import { TextField } from '@kiezcoins/ui/components/Form';
import { HeroScreen } from '../../../components/Screen';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { TextHero, isTextPost } from '../../../components/TextSheets';
import { RiddleAnswer, RiddleRewardComment } from '../../../components/feed/RiddleAnswer';
import { beforeAfterDuration, meInProgress, formatBountyShort, formatCents, formatDayMonthShort, formatEuro, formatHoursMinutes, formatRelative } from '../../../data/format';
import { WithMentions, postText } from '../../../components/WithMentions';
import { isSharedBounty, payoutOf, shareCentsOf, sharedBountyText } from '../../../data/coins';
import {
  freeSpots,
  isMultiPerson,
  maxParticipants,
  isParticipant,
  joinRequests,
  myParticipation,
  participantsOpen,
  weChallengeAfter,
} from '../../../data/weChallenge';
import { ParticipantsSection } from '../../../components/Participants';
import { useRequireKiez } from '../../../data/kiez';
import { isModerator, recordView } from '../../../data/remote';
import { useFeature } from '../../../data/unlock';
import { coordsIfAllowed, distanceMeters, KIEZ_RADIUS_METERS, type Coords } from '@kiezcoins/daten/data/location';
import { useChallenge, useStore } from '../../../data/store';
import { isPostOnly, SHOW_OPERATION_NAME, type ChallengeStatus } from '../../../data/types';
import { themed, color, radius, size, space, text } from '@kiezcoins/ui/theme/tokens';
import { askCrosspost, DELETE_TEXT, DELETE_TITLE, nounOf, restoreWithChoice } from '../../../components/CrosspostDialog';
import { crosspostTargets } from '../../../data/crosspost';
import { t, tAbout } from '@kiezcoins/sprache/texts';
import { rememberMove, type MoveTarget } from '../../../data/movedPosts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Überschrift der Post-Seite je Art, wie im Löschdialog (2026-12-22): Ein Post heißt Post, ein Rätsel Rätsel.
 * [ohne Gruppe, in einer Gruppe]
 */
const PAGE_TITLE: Record<ReturnType<typeof nounOf>, [string, string]> = {
  post: ['Post', 'Post in der Gruppe'],
  riddle: ['Rätsel', 'Rätsel in der Gruppe'],
  challenge: ['Challenge', 'We-Challenge in der Gruppe'],
};

const REWARD_DONE = new Set(['confirmed', 'payment_open', 'paid_marked', 'paid']);

// Vorschläge des Katers für den Operationsnamen (später aus einer Wortliste)
const operationNames = ['Operation Gießkanne', 'Operation Igelglück', 'Operation Besenstiel', 'Operation Sonnenschirm'];
const suggestName = (id: string) => operationNames[[...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % operationNames.length];

/**
 * Route `challenge/[id]` (Push). Figma: `challenge/detail` (Status open),
 * `challenge/detail--accepted` und `--accepted--named` (nur für die Person, die angenommen hat).
 */
/** Status, in denen die Challenge noch läuft */
const RUNNING = new Set<ChallengeStatus>(['open', 'accepted', 'reported', 'rejected']);

/** Bereich (unter „Privat“ gelb) setzt RouteSpace zentral aus dem Post (Daria, 2026-11-15) */
export default function ChallengeDetail() {
  useLook();
  // `kommentare`: aus Feed oder „Deine Challenges“ direkt zu den Kommentaren
  const { id, kommentare: commentsParam } = useLocalSearchParams<{ id: string; kommentare?: string }>();
  const router = useRouter();
  const goBack = useGoBack();
  const share = useShareChallenge();
  const { currentUserId, users, dispatch, mode, profile, blockedIds } = useStore();

  const { challenge, author } = useChallenge(id);
  // Schreiben nur mit Kiez (grobe Verortung); Beispieldaten und Gruppenaufgaben immer
  const canWrite = mode === 'demo' || !!profile.kiez || !!challenge?.groupId;
  // Gruppenaufgaben brauchen keinen Kiez
  const needKiez = () => !!challenge?.groupId || requireKiezRaw();
  const requireKiezRaw = useRequireKiez();
  const [menuOpen, setMenuOpen] = useState(false);
  // Steht Text im Kommentarfeld, schickt der Hauptknopf ihn ab statt z. B. „Erledigt melden“ (Daria, 2026-11-09)
  const [writing, setWriting] = useState(false);
  const sendComment = useRef<(() => void) | null>(null);
  // Bildkommentare (Daria, 2026-11-10): Bild-Knopf im Kommentarfeld, Moderation darf Kommentare löschen
  const allowCommentImage = useFeature('bildkommentare', challenge?.groupId);
  const [moderator, setModerator] = useState(false);
  useEffect(() => {
    if (mode === 'live') isModerator().then(setModerator);
  }, [mode]);
  // Eigener Standort für die 5-km-Regel (Daria, 29.10.2026). Ohne Freigabe: null, dann nur Anfrage.
  const [here, setHere] = useState<Coords | null>(null);
  useEffect(() => {
    let active = true;
    coordsIfAllowed().then((c) => active && setHere(c));
    return () => {
      active = false;
    };
  }, []);
  // Tipp irgendwo außerhalb schließt das Menü (Daria, 22.10.2026). Der Tipp selbst geht normal weiter.
  const menuClosedAt = useRef(0);
  const menuRect = useRef<Rect | undefined>(undefined);
  // Lage von Knopf und Ansicht im Fenster, gemessen beim Öffnen
  const rootRef = useRef<View>(null);
  const menuButtonRef = useRef<View>(null);
  const [menuAnchor, setMenuAnchor] = useState<{ anchor: Rect; bounds: Rect } | null>(null);
  const toggleMenu = () => {
    // Gerade durch den Tipp geschlossen: nicht gleich wieder öffnen
    if (Date.now() - menuClosedAt.current <= 400) return;
    if (menuOpen) return setMenuOpen(false);
    menuRect.current = undefined;
    menuButtonRef.current?.measureInWindow((x, y, w, h) =>
      rootRef.current?.measureInWindow((bx, by, bw, bh) => {
        setMenuAnchor({ anchor: { x, y, w, h }, bounds: { x: bx, y: by, w: bw, h: bh } });
        setMenuOpen(true);
      }),
    );
  };
  const closeMenuOnTouch = (e: GestureResponderEvent) => {
    const r = menuRect.current;
    const { pageX: px, pageY: py } = e.nativeEvent;
    const inside = r && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
    if (menuOpen && !inside) {
      menuClosedAt.current = Date.now();
      setMenuOpen(false);
    }
    return false;
  };
  const [operationName, setOperationName] = useState(() => (id ? suggestName(id) : ''));
  const authorId = challenge?.authorId;

  // Aufruf zählen: einmal pro Person, nicht bei eigenen Challenges
  useEffect(() => {
    if (mode !== 'live' || !id || !authorId || authorId === currentUserId) return;
    recordView(id).catch(() => undefined);
  }, [mode, id, authorId, currentUserId]);

  if (!challenge || !author) {
    return (
      <SubScreen title="Challenge" navigation="back" onLeadingPress={goBack}>
        <Text style={styles.secondary}>Diese Challenge gibt es nicht mehr.</Text>
      </SubScreen>
    );
  }

  const isAuthor = challenge.authorId === currentUserId;
  const isAssignee = challenge.assigneeId === currentUserId;
  // Mehrere Personen (Daria, 27.10.2026): Alle Teilnehmenden sehen „angenommen“-Inhalte, die erste Person meldet erledigt
  const multi = isMultiPerson(challenge);
  // Weiter als 5 km oder ohne Standort: nur auf Anfrage (wie Migration 20261029000100). Gruppenaufgaben und
  // Challenges ohne Punkt wie bisher.
  const far = !challenge.groupId && !!challenge.coords && (!here || distanceMeters(here, challenge.coords) > KIEZ_RADIUS_METERS);
  const approval = challenge.joinMode === 'approval' || far;
  const mine = myParticipation(challenge, currentUserId);
  const acceptedByMe = challenge.status === 'accepted' && isParticipant(challenge, currentUserId);
  // Erledigt melden: jede teilnehmende Person, für alle (Daria, 28.10.2026)
  const reportsForAll = acceptedByMe;
  // Ohne Operationsnamen gilt jede angenommene Challenge als getauft (OPERATIONSNAME_ZEIGEN)
  const named = !SHOW_OPERATION_NAME || challenge.operationName !== undefined;
  const isBeforeAfter = challenge.type === 'before_after';
  // Vorher-Nachher: erst das Vorher-, dann das Nachher-Foto in der Galerie
  const image = isBeforeAfter ? (challenge.imageBefore ?? challenge.image) : (challenge.image ?? challenge.imageAfter);
  // Erledigte We-Challenge: das Erledigungsfoto als Nachher direkt nach dem Aufgabenfoto (Daria, 27.10.2026)
  const weAfter = weChallengeAfter(challenge);
  const extras = challenge.extraImages?.map((e) => e.photo);
  const moreImages = isBeforeAfter
    ? challenge.imageAfter && challenge.imageBefore
      ? [challenge.imageAfter]
      : undefined
    : weAfter
      ? [weAfter, ...(extras ?? [])]
      : extras;
  // Marken auf den Fotos wie im Feed: Me-Challenge und erledigte We-Challenge zeigen Vorher und Nachher (Daria, 2026-11-30)
  const imageTags = isBeforeAfter
    ? challenge.imageBefore || !challenge.imageAfter
      ? ['Vorher', 'Nachher']
      : ['Nachher']
    : weAfter
      ? ['Vorher', 'Nachher']
      : undefined;
  const baDuration = isBeforeAfter ? beforeAfterDuration(challenge) : undefined;
  // Post nur mit Text: Blätter an der Stelle des Fotos (Daria, 07.11.2026)
  // Rätsel (Daria, 10.12.2026): die Frage auf dem Blatt, darunter die Eingabe der Lösung. Gelöst bleibt das Blatt, die
  // Belohnung kommt als Kommentar der Krabbe unter „Gelöst!“ (Daria, 12.12.2026); die Autor:in sieht sie oben.
  const riddleSheet = challenge.riddle && challenge.status !== 'draft' ? challenge.riddle : undefined;
  const lockedRiddle = riddleSheet && !riddleSheet.open ? riddleSheet : undefined;
  const riddleReward = riddleSheet?.reward;
  const mySolvedId = riddleReward ? challenge.comments.find((c) => c.riddleSolved && c.authorId === currentUserId)?.id : undefined;
  const textPages = riddleSheet && !riddleSheet.image ? [riddleSheet.question] : isTextPost(challenge) ? challenge.pages : undefined;

  const giveBack = () =>
    multi
      ? Alert.alert(t('Aussteigen?'), t('Dein Platz wird frei. Ohne Teilnehmende ist die Challenge wieder für alle offen.'), [
          { text: t('Abbrechen'), style: 'cancel' },
          { text: t('Aussteigen'), style: 'destructive', onPress: () => dispatch({ type: 'leave', id: challenge.id }) },
        ])
      : Alert.alert('Challenge abgeben?', 'Die Challenge ist danach wieder für alle offen.', [
          { text: 'Abbrechen', style: 'cancel' },
          { text: 'Abgeben', style: 'destructive', onPress: () => dispatch({ type: 'giveBack', id: challenge.id }) },
        ]);
  const withdraw = () =>
    Alert.alert(t('Anfrage zurückziehen?'), undefined, [
      { text: t('Abbrechen'), style: 'cancel' },
      { text: t('Zurückziehen'), style: 'destructive', onPress: () => dispatch({ type: 'leave', id: challenge.id }) },
    ]);

  // Coins (Migration 20261028000400): jede Person bestätigt den Empfang ihres Anteils selbst
  const myLine = payoutOf(challenge, currentUserId);
  const canConfirmReceived = myLine
    ? !!myLine.paidMarkedAt && !myLine.paidAt && (challenge.status === 'payment_open' || challenge.status === 'paid_marked')
    : isAssignee && challenge.status === 'paid_marked';
  const sharedBounty = isSharedBounty(challenge);
  const takingPart = isParticipant(challenge, currentUserId) || !!myLine;
  // Weitere Teilnehmende geben ihre Zahlungsdaten hier frei; die erste Person beim Erledigt-Melden
  const needsShare =
    !!challenge.bountyAmount &&
    !isAuthor &&
    takingPart &&
    !challenge.payoutShare &&
    !myLine?.paidMarkedAt &&
    (challenge.status === 'reported' || challenge.status === 'payment_open' || (challenge.status === 'accepted' && !isAssignee));

  let actions: React.ReactNode = null;
  // Nur ein Bild oder Vorher-Nachher: nichts anzunehmen
  const isPhoto = isPostOnly(challenge.type);
  const joinOpen = !isAuthor && !isPhoto && participantsOpen(challenge);
  if (joinOpen && mine?.status === 'requested') {
    actions = <Button label="Anfrage zurückziehen" variant="secondary" onPress={withdraw} />;
  } else if (joinOpen && !mine && freeSpots(challenge) > 0 && (challenge.status === 'open' || multi)) {
    const join = () => needKiez() && dispatch({ type: 'join', id: challenge.id, coords: here ?? undefined, far });
    actions = approval ? (
      <Button icon="wir-schaffen-das" label="Anfrage senden" onPress={join} />
    ) : multi ? (
      <Button icon="wir-schaffen-das" label="Mitmachen" onPress={join} />
    ) : (
      <Button icon="wir-schaffen-das" label={challenge.groupId ? 'We-Challenge annehmen' : 'Challenge annehmen'} onPress={join} />
    );
  } else if (reportsForAll) {
    actions = (
      <>
        <Button label="Erledigt melden" onPress={() => router.push(`/challenge/${challenge.id}/complete`)} />
        <Button label={multi ? 'Aussteigen' : 'Challenge abgeben'} variant="secondary" onPress={giveBack} />
      </>
    );
  } else if (acceptedByMe) {
    actions = <Button label="Aussteigen" variant="secondary" onPress={giveBack} />;
  } else if (isAuthor && challenge.status === 'reported') {
    actions = <Button label="Erledigung prüfen" onPress={() => router.push(`/challenge/${challenge.id}/review`)} />;
  } else if (isAuthor && challenge.status === 'payment_open') {
    actions = <Button label="Coins bezahlen" onPress={() => router.push(`/challenge/${challenge.id}/pay`)} />;
  } else if (canConfirmReceived) {
    actions = <Button label="Coins bestätigen" onPress={() => router.push(`/challenge/${challenge.id}/received`)} />;
  } else if (isAuthor && meInProgress(challenge)) {
    // Offene Me-Challenge: weiter zum Timer oder Nachher (Daria, 2026-11-09)
    actions = <Button icon="camera" label="Nachher aufnehmen" onPress={() => router.push({ pathname: '/before-after/[id]', params: { id: challenge.id } })} />;
  }
  // Beim Schreiben ersetzt „Nachricht abschicken“ alle Knöpfe, damit niemand versehentlich erledigt meldet oder aussteigt
  if (writing && actions) actions = <Button label="Nachricht senden" onPress={() => sendComment.current?.()} />;

  const openProfile = (userId: string) =>
    router.push({ pathname: '/user/[id]', params: { id: userId, challengeId: challenge.id } });

  const amount = challenge.bountyAmount ? formatEuro(challenge.bountyAmount) : '';
  // Eigene Challenge, die noch niemand angenommen hat: bearbeiten oder schließen
  // Vorher-Nachher lässt sich nach dem Posten nur löschen
  const canManage = isAuthor && challenge.status === 'open' && !challenge.assigneeId && !isBeforeAfter && !challenge.riddle;
  // Verschieben nach Privat, Kiez oder Überall, auch bei Me-Challenges nach dem Posten (Daria, 2026-11-16:
  // „Ich habe eine Me-Challenge bei mir gepostet und möchte sie jetzt verschieben“). Privat geht nur für Bild und
  // Me-Challenge ohne Coins, wie im Bearbeiten-Screen.
  const canMove = isAuthor && !challenge.groupId && !challenge.assigneeId && (challenge.status === 'open' || challenge.status === 'closed');
  const canBePrivate = (challenge.type === 'photo' || isBeforeAfter) && !challenge.bountyAmount;
  // Danach zurück in den Feed; dort steht an seiner Stelle „Dein Post wurde verschoben.“ (Daria, 2026-11-16)
  const moveTo = (to: MoveTarget) => {
    rememberMove(challenge.id, { before: { private: !!challenge.private, localOnly: !!challenge.localOnly }, to });
    dispatch({ type: 'setAudience', id: challenge.id, private: to === 'private', localOnly: to === 'nearby' });
    goBack();
  };
  const askMove = () => {
    const here = challenge.private ? 'private' : challenge.localOnly ? 'nearby' : 'everywhere';
    const options = [
      { key: 'private' as const, text: t('Nach Privat'), show: canBePrivate },
      { key: 'nearby' as const, text: t('In den Kiez (5 km)'), show: true },
      { key: 'everywhere' as const, text: t('Nach „Überall“'), show: true },
    ].filter((o) => o.show && o.key !== here);
    Alert.alert(t('Wohin verschieben?'), here === 'private' ? t('Im Kiez und in „Überall“ sehen den Post auch andere.') : undefined, [
      ...options.map((o) => ({ text: o.text, onPress: () => moveTo(o.key) })),
      { text: t('Abbrechen'), style: 'cancel' as const },
    ]);
  };
  // Löschen bis jemand annimmt, auch geschlossene (Migration 20261021000300)
  const canDelete = isAuthor && (challenge.status === 'open' || challenge.status === 'closed') && !challenge.assigneeId;
  const description = challenge.type === 'wave' ? challenge.challengeText?.trim() : postText(challenge);
  const askWhy = joinOpen && !mine && far && challenge.joinMode !== 'approval' && freeSpots(challenge) > 0;
  const askCoins = !!challenge.bountyAmount && !isAuthor;
  const authorLocation = acceptedByMe ? (challenge.kiez ?? challenge.location) : challenge.location;
  const descriptionText = description ? (
    <Text style={styles.description} selectable>
      {isBeforeAfter || challenge.type === 'photo' || challenge.type === 'individual' ? <WithMentions value={description} /> : description}
    </Text>
  ) : null;

  const closeChallenge = () =>
    Alert.alert(
      'Challenge schließen?',
      challenge.groupId
        ? 'Deine Gruppenmitglieder können diese Challenge danach nicht mehr annehmen. Sie bleibt im Feed sichtbar.'
        : 'Deine Nachbar:innen können diese Challenge danach nicht mehr annehmen. Sie bleibt im Feed sichtbar.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Schließen',
          style: 'destructive',
          onPress: () => dispatch({ type: 'close', id: challenge.id }),
        },
      ],
    );

  // Wiederherstellen (Daria, 2026-11-01): Posts kommen samt Likes und Kommentaren zurück. Eine Challenge mit
  // abgelaufener Frist braucht eine neue Frist und geht dafür ins Bearbeiten.
  const restore = () => {
    if (!isPhoto && new Date(challenge.deadline).getTime() <= Date.now()) {
      if (needKiez()) router.push(`/challenge/${challenge.id}/edit`);
      return;
    }
    if (!needKiez()) return;
    restoreWithChoice(challenge).then((crosspost) => crosspost && dispatch({ type: 'restore', id: challenge.id, crosspost }));
  };

  // Löschen: nur solange niemand angenommen hat. Sonst Hinweis mit Weg zum Kundenservice (wie in „Deine Challenges“).
  const deleteChallenge = () => {
    if (!canDelete) {
      Alert.alert(
        'Löschen geht nicht mehr',
        challenge.assigneeId
          ? 'Jemand hat die Challenge schon angenommen. Damit niemand umsonst loszieht, lässt sie sich nicht mehr löschen. Der Kundenservice hilft Dir weiter.'
          : 'Erledigte Challenges bleiben in der Timeline sichtbar. Der Kundenservice hilft Dir weiter.',
        [
          { text: 'OK', style: 'cancel' },
          {
            text: 'Kundenservice',
            onPress: () =>
              router.push({
                pathname: '/account/support',
                params: { text: `Ich möchte meine Challenge „${challenge.title || 'Ohne Titel'}“ löschen. Grund: ` },
              }),
          },
        ],
      );
      return;
    }
    crosspostTargets(challenge.id, 'delete').then((targets) => {
      // Weitergepostet: Rückfrage mit Schaltern pro Plattform
      if (targets.length) {
        askCrosspost('delete', targets, challenge).then((crosspost) => {
          if (!crosspost) return;
          goBack();
          dispatch({ type: 'delete', id: challenge.id, crosspost });
        });
        return;
      }
      Alert.alert(DELETE_TITLE[nounOf(challenge)], DELETE_TEXT[nounOf(challenge)], [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Löschen',
          style: 'destructive',
          onPress: () => {
            goBack();
            dispatch({ type: 'delete', id: challenge.id });
          },
        },
      ]);
    });
  };

  // Zeitangaben nur, solange die Challenge läuft
  const running = RUNNING.has(challenge.status);
  const showDeadline = running && !isPhoto;
  // Belohnung: offen mit Kristall und Münzen, erledigt mit Haken, geschlossen gar nicht (wie im Feed)
  const rewardsDone = REWARD_DONE.has(challenge.status);
  const rewardsShown = challenge.status !== 'closed';
  // Menü „Weitere Aktionen“ (eigene Challenge: Verwalten, fremde: Melden): liegt über der ganzen Ansicht, damit es nirgends
  // abgeschnitten wird, und klappt dahin auf, wo Platz ist (Daria, 2026-11-25)
  const toggleLocalOnly = () => dispatch({ type: 'setLocalOnly', id: challenge.id, localOnly: !challenge.localOnly });
  const menu =
    menuOpen && menuAnchor ? (
      <FloatingMenu anchor={menuAnchor.anchor} bounds={menuAnchor.bounds} onRect={(r) => (menuRect.current = r)}>
        {/* Einträge und Reihenfolge aus data/actions.ts (postMenu); Trennlinien wie bisher nur hier */}
        <ActionItems
          divided
          onDone={() => setMenuOpen(false)}
          items={resolveActions(
            postMenu({
              isAuthor,
              canManage,
              canMove,
              // Umkreis-Begrenzung nachträglich ändern (Daria, 29.10.2026)
              canLimit: !challenge.groupId && !challenge.private && challenge.status !== 'deleted',
              localOnly: !!challenge.localOnly,
              deleted: challenge.status === 'deleted',
            }),
            {
              close: closeChallenge,
              move: askMove,
              limitLocal: toggleLocalOnly,
              showEverywhere: toggleLocalOnly,
              restore,
              // Ausgegraut, aber tippbar: Die Meldung erklärt, warum es nicht geht
              delete: { onPress: deleteChallenge, muted: !canDelete },
              manageAll: () => router.push({ pathname: '/manage', params: { fokus: challenge.id } }),
              report: () => router.push(`/challenge/${challenge.id}/report`),
            },
          )}
        />
      </FloatingMenu>
    ) : null;
  const summary = (
    <>
      <View style={styles.statusWrap}>
        <View style={styles.statusRow}>
          <StatusBadge status={challenge.status} challenge={challenge} photo={isPhoto && !isBeforeAfter} beforeAfter={isBeforeAfter} textOnly={!!textPages} />
          <Text style={[styles.caption, styles.flex]}>{running ? formatRelative(challenge.createdAt) : ''}</Text>
          {/* Stift für Bearbeiten neben den drei Punkten, solange der Post sich bearbeiten lässt (Daria, 01.12.2026:
              „Also Stift und die drei Punkte“). „Bearbeiten“ steht dann nicht noch einmal im Menü. */}
          {canManage ? (
            <IconButton
              icon="pencil"
              iconSize={size.icon}
              iconColor={color.text.secondary}
              accessibilityLabel={t('Post bearbeiten')}
              onPress={() => router.push(`/challenge/${challenge.id}/edit`)}
              style={styles.edit}
            />
          ) : null}
          {/* Die Punkte enden an der Kante der Spalte wie Blase, Foto und Kommentarfeld darunter: Es zählt das Icon,
              nicht seine Druckfläche (UX_UI_Regeln „Knöpfe ohne Hover“; Maria, 2026-12-28: „rechts nicht aligned“) */}
          <View ref={menuButtonRef} collapsable={false} style={{ marginRight: -iconEdge('more', size.icon).right }}>
            {isAuthor || (challenge.status !== 'draft' && challenge.status !== 'deleted') ? (
              // Drei Punkte für die eigene wie für eine fremde Challenge (Daria, 01.12.2026): Das Zahnrad steht nur dort,
              // wo es eine eigene Seite öffnet, das Menü an Ort und Stelle tragen drei Punkte. Fremd steht dort nur „Melden“.
              <IconButton
                icon="more"
                iconSize={size.icon}
                iconColor={color.text.secondary}
                accessibilityLabel={t('Weitere Aktionen')}
                onPress={toggleMenu}
                style={menuOpen ? styles.moreOpen : undefined}
              />
            ) : null}
          </View>
        </View>
      </View>
      {/* Ohne Titel keine Zeile (Daria, 06.11.2026). Beim Text-Post steht er auf dem ersten Blatt. */}
      {challenge.title.trim() && !textPages ? (
        <Text style={styles.headline} accessibilityRole="header">
          {challenge.title}
        </Text>
      ) : null}
      {(rewardsShown && (challenge.edensteine || challenge.bountyAmount)) || showDeadline ? (
      <View style={styles.metrics}>
        {rewardsDone ? (
          // Erledigt: Haken und Zahl, schwarz-weiß, ohne Verlauf und Bewegung (Daria, 09.11.2026)
          <>
            {challenge.edensteine ? (
              <View style={[styles.metric, styles.metricDone]}>
                <DoneReward value={String(challenge.edensteine)} accessibilityLabel={t('{edensteine} Edensteine, erledigt', { edensteine: challenge.edensteine })} />
              </View>
            ) : null}
            {challenge.bountyAmount ? (
              <View style={[styles.metric, styles.metricDone]}>
                <DoneReward label="Coins" value={formatBountyShort(challenge.bountyAmount)} accessibilityLabel={t('Coins: {amount} Euro, erledigt', { amount: challenge.bountyAmount })} />
              </View>
            ) : null}
          </>
        ) : rewardsShown ? (
          <>
            {challenge.edensteine ? (
              <View style={styles.metric}>
                {/* Ein einzelner, großer Kristall (Daria, 22.10.2026) */}
                <LivingCrystal height={52} seed={challenge.id} />
                <Text style={[styles.metricValue, styles.eden]}>{challenge.edensteine}</Text>
              </View>
            ) : null}
            {challenge.bountyAmount ? (
              <View style={styles.metric}>
                <CoinsIcon height={28} />
                <Text style={styles.metricLabel}>Coins</Text>
                <Text style={[styles.metricValue, styles.signal]}>{formatBountyShort(challenge.bountyAmount)}</Text>
              </View>
            ) : null}
          </>
        ) : null}
        {showDeadline ? (
          <View style={styles.deadline}>
            <DeadlineBadge deadline={challenge.deadline} />
          </View>
        ) : null}
      </View>
      ) : null}
      {sharedBounty ? (
        <Text style={styles.note}>
          {takingPart
            ? t('Die Coins werden geteilt. Dein Anteil: {share}.', { share: formatCents(shareCentsOf(challenge, currentUserId)) })
            : sharedBountyText(challenge.bountyAmount, maxParticipants(challenge))}
        </Text>
      ) : null}
    </>
  );

  const details = (
    <>
      {riddleReward && !mySolvedId ? <RiddleRewardComment reward={riddleReward} authorId={challenge.authorId} /> : null}
      {acceptedByMe ? (
        <>
          {/* Erst feiert der Kater, dann erklärt die Krabbe den Ablauf (Daria, 2026-11-11) */}
          <KaterCard>Cool, dass Du anpackst! Sowas lohnt sich im Leben safe.</KaterCard>
          {named ? (
            <Explanation
              question="Wie geht es jetzt weiter?"
              answer={
                !isAssignee
                  ? t('Jede teilnehmende Person kann die Challenge für alle als erledigt melden. Wenn {author} bestätigt, bekommst Du eine Nachricht.', {
                      author: author.firstName,
                    })
                  : t('Fotografiere am Ende das Ergebnis und melde die Challenge als erledigt. Sobald {name} bestätigt, bekommst Du eine Nachricht.', {
                      name: author.firstName,
                    })
              }
            />
          ) : (
            <KaterCard>Taufen wir das Baby, Baby? Ich hätte da eine Idee für einen Namen für Deine Operation.</KaterCard>
          )}
          <InfoRow icon="map-pin" value={challenge.location} />
          {(isAssignee ? challenge.acceptedAt : mine?.joinedAt) ? (
            <InfoRow
              icon="check"
              value={t('Von Dir angenommen am {acceptedAt}', {
                acceptedAt: formatDayMonthShort((isAssignee ? challenge.acceptedAt : mine?.joinedAt) ?? ''),
              })}
            />
          ) : null}
          {challenge.rejectionReason ? (
            <Notice
              variant="warning"
              message={tAbout(author, '{firstName} hat nicht als erledigt bestätigt: „{rejectionReason}“', { firstName: author.firstName, rejectionReason: challenge.rejectionReason })}
            />
          ) : null}
          {!named ? (
            <View style={styles.naming}>
              <TextField
                label="Operationsname (nur für Dich)"
                value={operationName}
                onChangeText={setOperationName}
                maxLength={40}
              />
              <Button
                label="Namen geben"
                variant="secondary"
                onPress={() => dispatch({ type: 'nameOperation', id: challenge.id, name: operationName })}
              />
            </View>
          ) : null}
        </>
      ) : null}
      {baDuration !== undefined ? (
        <InfoRow icon="clock-filled" value={t('In {duration} geschafft', { duration: formatHoursMinutes(baDuration) })} />
      ) : null}
      {!isAuthor && mine?.status === 'requested' ? (
        <Notice message={tAbout(author, 'Deine Anfrage ist bei {firstName}. Du bekommst Bescheid, sobald {firstName} antwortet.', { firstName: author.firstName })} />
      ) : null}
      {!isAuthor && mine?.status === 'unconfirmed' ? (
        <Notice variant="warning" message={tAbout(author, '{firstName} hat Dich beim Bestätigen nicht ausgewählt. Die Belohnung geht an die anderen.', { firstName: author.firstName })} />
      ) : null}
      {!isAuthor && (mine?.status === 'removed' || mine?.status === 'declined') ? (
        <Notice variant="warning" message={mine.status === 'removed' ? t('Du bist bei dieser Challenge nicht mehr dabei.') : t('Deine Anfrage wurde abgelehnt.')} />
      ) : null}
      {!isAuthor && !mine && multi && participantsOpen(challenge) && freeSpots(challenge) === 0 ? (
        <Notice message={t('Alle Plätze sind vergeben.')} />
      ) : null}
      {/* Wie im Chat: erst die Hinweise, dann die Fragen untereinander (Daria, 2026-11-09) */}
      {askWhy || askCoins ? (
      <View style={styles.questions}>
        {askWhy ? (
          // Erklärungen als Frage mit Antwort zum Aufklappen (Daria, 2026-11-09)
          <QuestionHint
            question={t('Warum kann ich nur anfragen?')}
            answer={
              here
                ? tAbout(author, 'Du bist mehr als 5 km entfernt. Du kannst anfragen, {firstName} entscheidet.', { firstName: author.firstName })
                : tAbout(author, 'Ohne Deinen Standort weiß die App nicht, ob Du in der Nähe bist. Du kannst anfragen, {firstName} entscheidet.', { firstName: author.firstName })
            }
          />
        ) : null}
        {askCoins && sharedBounty ? (
          <QuestionHint
            question={t('Wie funktioniert das mit den Coins?')}
            answer={tAbout(author, 'Die {amount} werden unter allen geteilt, die mitmachen. {firstName} zahlt jeder Person ihren Anteil direkt, zum Beispiel per Überweisung oder PayPal. KiezCoins bewegt kein Geld, alles beruht auf Vertrauen.', { firstName: author.firstName, amount })}
          />
        ) : askCoins ? (
          <QuestionHint
            question={t('Wie funktioniert das mit den Coins?')}
            answer={
              acceptedByMe
                ? tAbout(author, '{firstName} zahlt die {amount} direkt an Dich. Beim Erledigt-Melden gibst Du {firstName} dafür Deine IBAN oder PayPal frei. KiezCoins bewegt kein Geld, alles beruht auf Vertrauen.', { firstName: author.firstName, amount })
                : tAbout(author, '{firstName} zahlt die Coins direkt an Dich, zum Beispiel per Überweisung oder PayPal. KiezCoins bewegt kein Geld, alles beruht auf Vertrauen.', { firstName: author.firstName })
            }
          />
        ) : null}
      </View>
      ) : null}
      {/* Erst die Person, dann ihr Text in Textfarbe, ohne Trennlinie (Daria, 2026-11-09, Versuch 2 von 3) */}
      <View style={styles.authorAndText}>
        <AuthorRow
          user={author}
          location={authorLocation}
          onPress={() => openProfile(author.id)}
          showcase={
            challenge.showcase
              ? { ...challenge.showcase, onPress: () => router.push({ pathname: '/schaufenster/[id]', params: { id: challenge.showcase!.id } }) }
              : undefined
          }
        />
        {descriptionText}
      </View>
      {challenge.type === 'individual' && (multi || challenge.joinMode === 'approval' || joinRequests(challenge).length > 0 || (challenge.participants ?? []).length > 1) ? (
        <ParticipantsSection
          challenge={challenge}
          users={users}
          currentUserId={currentUserId}
          isAuthor={isAuthor}
          onOpenProfile={openProfile}
          onAnswer={(userId, accept) => dispatch({ type: 'answerRequest', id: challenge.id, userId, accept })}
          onRemove={(userId) => dispatch({ type: 'removeParticipant', id: challenge.id, userId })}
        />
      ) : null}
      {needsShare ? (
        <View style={styles.naming}>
          <Notice
            message={tAbout(author, 'Damit {firstName} Dir Deinen Anteil zahlen kann, gib Deine IBAN oder PayPal frei. {firstName} sieht sie erst nach der Bestätigung.', { firstName: author.firstName })}
          />
          <Button label="Zahlungsdaten freigeben" variant="secondary" onPress={() => router.push(`/challenge/${challenge.id}/complete/payout?nur=1`)} />
        </View>
      ) : null}
      {isAuthor && challenge.status === 'deleted' ? (
        <Button label={isPhoto ? 'Post wiederherstellen' : 'Challenge wiederherstellen'} variant="secondary" onPress={restore} />
      ) : null}
    </>
  );
  const comments = (
    <>
      {challenge.status !== 'draft' ? (
        <CommentSection
          comments={challenge.comments}
          users={users}
          currentUserId={currentUserId}
          // „Frag mich was!“ statt „Frage {Name} …“ (Daria, 2026-11-09)
          composerPlaceholder={isAuthor ? 'Antworten oder ergänzen …' : t('Frag mich was!')}
          onSend={
            challenge.status === 'closed' || challenge.status === 'deleted' || !canWrite
              ? undefined
              : (body, replyToId, photo) => needKiez() && dispatch({ type: 'addComment', id: challenge.id, body, replyToId, photo })
          }
          // Rätsel noch nicht gelöst: Das Kommentarfeld ist das Lösungsfeld, jeder Versuch ein Kommentar (Daria, 10.12.2026)
          after={(c) =>
            riddleReward && c.id === mySolvedId ? <RiddleRewardComment reward={riddleReward} authorId={challenge.authorId} style={styles.rewardComment} /> : null
          }
          composer={
            lockedRiddle && challenge.status !== 'closed' && challenge.status !== 'deleted' && canWrite ? (
              <RiddleAnswer challengeId={challenge.id} allow={needKiez} inComments />
            ) : undefined
          }
          audience={challenge.groupId ? 'Nur Eure Gruppe kann hier mitlesen.' : undefined}
          closedHint={
            challenge.status === 'closed'
              ? 'Die Challenge ist geschlossen. Neue Kommentare sind nicht mehr möglich.'
              : challenge.status === 'deleted'
                ? isPhoto
                  ? 'Der Post ist gelöscht und nur für Dich sichtbar. Neue Kommentare sind nicht möglich.'
                  : 'Die Challenge ist gelöscht und nur für Dich sichtbar. Neue Kommentare sind nicht möglich.'
                : 'Um mitzuschreiben, lege in Deinem Konto Deinen Kiez fest.'
          }
          onAuthorPress={openProfile}
          onLike={(comment) => dispatch({ type: 'toggleCommentLike', id: challenge.id, commentId: comment.id })}
          onLikesPress={(comment) =>
            router.push({ pathname: '/challenge/[id]/likes', params: { id: challenge.id, kommentar: comment.id } })
          }
          threadPeople={[
            challenge.authorId,
            ...(challenge.assigneeId ? [challenge.assigneeId] : []),
            ...(challenge.participants ?? []).filter((p) => p.status === 'joined').map((p) => p.userId),
          ]}
          hiddenIds={blockedIds}
          onDraftChange={setWriting}
          sendRef={sendComment}
          allowImage={allowCommentImage}
          canModerate={moderator}
          onDelete={(comment) => dispatch({ type: 'deleteComment', id: challenge.id, commentId: comment.id })}
          onReport={(comment) =>
            router.push({ pathname: '/user/[id]/report', params: { id: comment.authorId, challengeId: challenge.id } })
          }
        />
      ) : null}
    </>
  );

  // Ohne Bild (z. B. Gruppenaufgabe): Auch hier schließt ein Tipp außerhalb das Menü
  if (!image && !textPages) {
    return (
      <View ref={rootRef} collapsable={false} style={styles.flex} onStartShouldSetResponderCapture={closeMenuOnTouch}>
        <SubScreen
          title={PAGE_TITLE[nounOf(challenge)][challenge.groupId ? 1 : 0]}
          navigation="back"
          onLeadingPress={goBack}
          actions={actions}
        >
          {summary}
          {details}
          {comments}
        </SubScreen>
        {menu}
      </View>
    );
  }

  return (
    <View ref={rootRef} collapsable={false} style={styles.flex} onStartShouldSetResponderCapture={closeMenuOnTouch}>
    <HeroScreen
      scrollToEndOnOpen={!!commentsParam}
      slideIn
      image={image}
      hero={
        riddleSheet && !riddleSheet.image ? (
          <TextHero pages={[riddleSheet.question]} title={challenge.title.trim() || t('Rätsel')} fontKey={riddleSheet.font} stickers={riddleSheet.stickers} />
        ) : textPages ? (
          <TextHero pages={textPages} title={challenge.title} fontKey={challenge.sheetFont} series={challenge.series} stickers={challenge.stickers} />
        ) : undefined
      }
      moreImages={moreImages}
      imageLabel={challenge.title.trim() || t('Foto')}
      imageTags={textPages ? undefined : imageTags}
      photoText={challenge.type === 'photo' && image === challenge.image ? challenge.photoText : undefined}
      stickers={challenge.type === 'photo' && image === challenge.image ? challenge.stickers : undefined}
      captions={challenge.type === 'photo' && !textPages ? challenge.photoCaptions : undefined}
      onBackPress={() => goBack()}
      onSharePress={canShare(challenge, currentUserId) ? () => share(challenge) : undefined}
      imageOverlay={SHOW_OPERATION_NAME && acceptedByMe && challenge.operationName ? <OperationTag name={challenge.operationName} /> : undefined}
      actions={actions}
      summary={summary}
      below={comments}
    >
      {details}
    </HeroScreen>
    {menu}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  statusWrap: { zIndex: 10 },
  // Wie eine Antwort eingerückt (Comments `reply`): die Krabbe antwortet auf „Gelöst!“
  rewardComment: { marginLeft: space[48] },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  flex: { flex: 1 },
  moreOpen: { opacity: 0.7 },
  // Zwei 44-px-Flächen nebeneinander: etwas zusammenrücken, damit Stift und Punkte als Paar lesen
  edit: { marginRight: -space[8] },
  caption: { ...text.meta, color: color.text.secondary },
  // Sätze stehen in der Schrift des Texts, Mono nur für Angaben wie Zeit, Ort und Zählung (Daria, 2026-11-29)
  note: { ...text.caption, color: color.text.secondary },
  headline: { ...text.headline, color: color.text.primary },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8] },
  // Icon, Bezeichnung und Wert in einer Zeile
  metric: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[8],
    minHeight: size.touchTarget,
    paddingHorizontal: space[12],
    borderRadius: radius.lg,
    backgroundColor: color.bg.surface,
  },
  // Erledigt etwas kleiner
  metricDone: { minHeight: 36 },
  metricLabel: { ...text.meta, color: color.text.secondary },
  deadline: { justifyContent: 'center', minHeight: size.touchTarget },
  metricValue: { ...text.metricSm, color: color.text.primary },
  signal: { color: color.accent.signal },
  eden: { color: color.accent.confirmation },
  description: { ...text.body, color: color.text.primary },
  authorAndText: { gap: space[12] },
  // Fragen derselben Seite dicht untereinander; offen bringt QuestionHint selbst den größeren Abstand mit (Daria, 2026-11-09)
  questions: { gap: CHAT_GAP_SAME },
  secondary: { ...text.body, color: color.text.secondary },
  naming: { gap: space[12] },
}));
