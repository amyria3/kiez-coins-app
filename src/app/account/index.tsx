import { useCallback, useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { readyToSignOut } from '@kiezcoins/daten/lib/offline';
import { Alert, Animated, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { FieldGroup, Notice, SettingsSections } from '@kiezcoins/ui/components/Content';
import { CrownIcon } from '@kiezcoins/ui/components/icons/Brand';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';

import { Marked, NavGroup, NavGroupRow, NavList, NavRow } from '@kiezcoins/ui/components/Rows';
import { ProfileHeader } from '../../components/ProfileHeader';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { TabBar } from '../../components/TabBar';
import { SurveyOverlay } from '../../components/SurveyOverlay';
import { salutation } from '../../data/format';
import { katerSaying } from '../../data/kater';
import { useAuth } from '../../data/auth';
import { upsertAccount } from '../../lib/accountVault';
import { isModerator, loadFriends } from '../../data/remote';
import { useCurrentUser, useStore } from '../../data/store';
import { themed, color, nameFont, space, text } from '@kiezcoins/ui/theme/tokens';
import { Text } from '@kiezcoins/ui/components/T';
import { getLanguage, getLanguageChoice, languages, t } from '@kiezcoins/sprache/texts';
import { useLook, appLook, lookName } from '@kiezcoins/ui/theme/look';
import { useModes } from '../../data/features';
import { useFunctionCount } from '../../components/FeatureSwitches';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useMyShowcases, useShowcaseOffered, type TeamCardPerson } from '../../data/showcase';
import { loadMyCards } from '../../data/teamCards';
import type { Group } from '../../data/types';
import { installedVersionLabel } from '../../data/appRelease';
import { PageSlideProvider, usePageSlide } from '../../lib/pageSlide';
import { useDesktop } from '@kiezcoins/ui/theme/layout';
import { feedHref, groupFeedHref } from '../../lib/feedLink';
import { matchRow, searchWords } from '../../data/accountSearch';
import pageTexts from '../../data/kontoSuche.json';
import { PRIVACY_FAQ } from '../../data/privacy';
import { legalDocs, type LegalDocId } from '../../data/legal';

/** Route `account` (Push, aus dem Burger-Menü im Feed). Figma: `account`, `account--edit-*`. */
export default function Account() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  /**
   * Suche (Maria Arkadieff, 28.12.2026: „einen versteckten Input, der quasi ausfährt … Volltext-Suche“): Die Lupe im
   * Kopf fährt das Feld aus. Mit einer Suche bleiben nur die Zeilen stehen, die passen, in ihren Abschnitten. Gesucht
   * wird in der Zeile selbst und im Text der Seite, die sie öffnet (src/data/accountSearch.ts); passt nur die Seite,
   * steht die Fundstelle als Unterzeile da.
   */
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const words = searchOpen ? searchWords(query) : [];
  const searching = words.length > 0;
  const language = getLanguage();
  // Neu übersetzen, wenn die Sprache wechselt: `t` liest sie selbst
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pages = useMemo(() => accountPages(), [language]);
  /** `false`: Zeile fällt weg; `true`: Zeile wie immer; Text: Fundstelle auf ihrer Seite */
  const rowMatch = (page: string | null, own: (string | null | undefined)[]) =>
    searching ? matchRow(words, own.filter((x): x is string => !!x).map((x) => t(x)), page ? (pages[page] ?? []) : []) : true;
  /** Zeile mit Icon (`NavGroupRow`), passt sie nicht zur Suche: null */
  const groupRowIf = (page: string | null, props: ComponentProps<typeof NavGroupRow> & { key?: string }) => {
    const m = rowMatch(page, [props.title, props.description]);
    if (m === false) return null;
    const { key, ...rest } = props;
    return <NavGroupRow key={key ?? page ?? props.title} {...rest} description={typeof m === 'string' ? m : props.description} marks={searching ? words : undefined} />;
  };
  /** Zeile der Listen (`NavRow`), passt sie nicht zur Suche: null */
  const rowIf = (page: string | null, props: ComponentProps<typeof NavRow>) => {
    const m = rowMatch(page, [props.label, props.value]);
    if (m === false) return null;
    return <NavRow key={page ?? props.label} {...props} note={typeof m === 'string' ? m : undefined} marks={searching ? words : undefined} />;
  };
  const { profile, groups, mode, blockedIds } = useStore();
  const me = useCurrentUser();
  const { signOut, hasPassword, session, accounts, canAddAccount, switchAccount } = useAuth();
  const modes = useModes();
  // Schaufenster unter „Meine Gruppen“, wenn Schaufenster für die Person freigeschaltet ist (Daria, 2026-11-10) und sie es
  // in der Einführung nicht abgelehnt hat (Daria, 01.12.2026)
  const showcase = useShowcaseOffered();
  const myShowcases = useMyShowcases();
  // Zählung unter „Funktionen“: jeder Schalter auf der Seite (FeatureSwitches.tsx)
  const functions = useFunctionCount();
  // „Moderation“ nur für Personen in der Tabelle `moderators`
  const [moderator, setModerator] = useState(false);
  const [survey, setSurvey] = useState(false);
  // Ein Spruch je Besuch der Seite
  const [catSaying] = useState(() => katerSaying('sprueche')?.text);
  // Offene Freundschaftsanfragen als Zahl an der Zeile
  const [friendRequests, setFriendRequests] = useState(0);
  useEffect(() => {
    if (mode !== 'live') return;
    loadFriends(me.id).then(
      (l) => setFriendRequests(l?.incoming.length ?? 0),
      () => {},
    );
  }, [mode, me.id]);
  /**
   * Die persönliche Visitenkarte (Daria, 02.12.2026: „My personal digital business card, da ich davon nur 1 haben kann.
   * Alles andere ist Gruppen zugeordnet“): die eine Karte ohne Bezug. Gibt es sie, öffnet die Zeile sie, sonst das
   * Formular zum Anlegen. Karten zu einer Gruppe stehen in der Zeile ihrer Gruppe (Maria, 20.12.2026).
   * undefined: lädt noch oder nicht ladbar.
   */
  const [myCards, setMyCards] = useState<TeamCardPerson[] | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      if (mode !== 'live' || !me.id) return;
      loadMyCards(me.id).then(
        (all) => all && setMyCards(all),
        () => {},
      );
    }, [mode, me.id]),
  );
  const personalCard = myCards ? (myCards.find((c) => !c.groupId)?.id ?? null) : undefined;
  /**
   * Am Desktop stehen „Was Du so machst“, Gruppen, Schaufenster und die Digitale Visitenkarte als eigene Einträge in der
   * Seitenleiste (Daria, 2026-11-29: „Deine Gruppen, Dein Schaufenster und Deine Visitenkarte hätte ich gern auch
   * hier“). Ein Ziel steht nur an einem Ort, deshalb fallen ihre Zeilen hier am Desktop weg. Am Handy bleibt die
   * Leiste unten bei ihren fünf Feldern, und die vier Ziele bleiben hier im Menü.
   */
  const { desktop } = useDesktop();
  const languageName = getLanguageChoice() === 'auto' ? t('Wie das Handy') : languages.find((l) => l.code === getLanguage())?.name;
  useEffect(() => {
    if (mode === 'live') isModerator().then(setModerator);
  }, [mode]);

  // Konten auf diesem Gerät (Daria, 2026-11-30): Wechsel ohne Passwort. Das aktive Konto steht oben im Kopf,
  // die anderen direkt darunter; „Konto hinzufügen“ steht bei den übrigen Kontozeilen.
  const otherAccounts = accounts.filter((a) => a.userId !== session?.user.id);
  const [switching, setSwitching] = useState<string | null>(null);
  const switchTo = async (userId: string) => {
    if (switching) return;
    setSwitching(userId);
    const failure = await switchAccount(userId);
    setSwitching(null);
    if (failure) Alert.alert(t('Wechsel hat nicht geklappt'), failure);
  };
  // Name und Bild des aktiven Kontos für die Liste aktuell halten
  const avatarUri = typeof me.avatar === 'object' && me.avatar && 'uri' in me.avatar ? (me.avatar.uri as string | undefined) : undefined;
  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || !profile.handle || session?.user.is_anonymous) return;
    upsertAccount({ userId, name: profile.handle, avatarUrl: avatarUri });
  }, [session?.user.id, session?.user.is_anonymous, profile.handle, avatarUri]);

  const payoutValue = me.payout?.iban ? 'IBAN hinterlegt' : me.payout?.paypal ? 'PayPal hinterlegt' : 'Nicht hinterlegt';

  // Wischen nach rechts zu den Nachrichten, wie zwischen den Reitern im Feed (lib/pageSlide, Daria, 2026-11-17)
  const slide = usePageSlide({ prev: () => router.dismissTo('/chat') });

  const toStart = async () => {
    // Was ohne Netz eingetragen ist und noch wartet, ginge beim Abmelden verloren: erst nachsenden oder fragen
    if (!(await readyToSignOut(session?.user.id))) return;
    // Weiteres Konto auf dem Gerät: Die App wechselt dorthin (2026-11-30)
    const switched = await signOut();
    router.dismissAll();
    router.replace(switched ? '/feed' : '/onboarding/welcome');
  };

  // Kiez: eigene Karten für Aktivität, Posts und Schaufenster. Mono: jeder Bereich eine Gruppe, Zeilen durch
  // Trennlinien getrennt, ohne graue Fläche (Daria, 2026-11-27: „Manchmal mit, manchmal ohne Trennlinie“)
  const oneGroup = !!color.accountCards.divider;
  // „Meine Aktivität“ führt zu Deinen Posts nach Bereich; gesucht wird nur in der Zeile selbst
  const activityRow = desktop
    ? null
    : groupRowIf(null, {
        key: 'aktivitaet',
        title: 'Meine Aktivität',
        description: 'Geschafft, Ziele und Gruppen',
        leading: <CrownIcon height={24} fill={color.accountCards.ink} />,
        background: color.accountCards.activity,
        onPress: () => router.push('/me'),
      });
  const postsRow = groupRowIf('posts', {
    title: 'Meine Posts',
    description: 'Entwürfe, offen, geschlossen',
    leading: <Icon name="ship" size={ROW_ICON} color={color.accountCards.ink} />,
    background: color.accountCards.posts,
    onPress: () => router.push('/manage'),
  });

  /**
   * Wie die Nachbarzeilen „Meine Kontakte“ und „Meine Gruppen“ (Daria, 02.12.2026: „wieso nicht my showcases?“): Der Titel
   * folgt der Zahl wie der Eintrag in der Seitenleiste (DesktopNav, „Dein/Deine Schaufenster“), die Unterzeile zeigt die
   * Zahl wie bei den Gruppen. Die Erklärung „Für Laden, Verein oder Club“ steht nur, solange es noch keins gibt. Bis die
   * Liste geladen ist, bleibt die Unterzeile leer, damit die Erklärung nicht kurz aufblitzt (ohne Konto gibt es keine Liste).
   */
  const ownShowcases = myShowcases?.length ?? 0;
  const showcaseRow = groupRowIf('schaufenster', {
    title: ownShowcases > 1 ? 'Meine Schaufenster' : ownShowcases === 1 ? 'Mein Schaufenster' : 'Schaufenster',
    description: ownShowcases
      ? t('{n, plural, one {# Schaufenster} other {# Schaufenster}}', { n: ownShowcases })
      : myShowcases || mode !== 'live'
        ? 'Für Laden, Verein oder Club'
        : undefined,
    leading: <Icon name="village" size={ROW_ICON} color={color.accountCards.ink} />,
    background: color.accountCards.showcase,
    onPress: () => router.push('/schaufenster/alle'),
  });
  // Die übrigen Visitenkarten unter den Schaufenstern (Daria, 02.12.2026: „My other business cards under my showcases“):
  // Karten zu einer Gruppe, mit oder ohne Schaufenster, und die Karten der Schaufenster, die Du mit pflegst. Die Zeile
  // führt zur Liste „Deine Visitenkarten“; die persönliche Karte steht oben unter „So sehen Dich andere“.
  const cardsRow = groupRowIf('visitenkarten', {
    title: 'Meine anderen Visitenkarten',
    description: 'Zu Gruppen und Schaufenstern',
    leading: <Icon name="business-card" size={ROW_ICON} color={color.accountCards.ink} />,
    background: color.accountCards.showcase,
    onPress: () => router.push('/visitenkarten'),
  });

  /**
   * Gruppen nach Rolle (Maria, 20.12.2026): „Gruppen und Schaufenster, die Du gegründet hast“ (Maria, 21.12.2026, vorher „Deine Gruppen & Schaufenster“), „Du bist
   * Mitglied“ die übrigen. Je Gruppe eine Zeile; Schaufenster und Deine Karte zur Gruppe stehen in der Unterzeile, damit
   * jede Karte bei ihrer Gruppe steht. Bei mehr als FEW_GROUPS führt wieder eine Zeile zur Liste.
   */
  const groupsShown = modes.isVisible('groups');
  const founded = groups.filter((g) => g.founderId === me.id);
  const joined = groups.filter((g) => g.founderId !== me.id);
  const groupRow = (g: Group) => {
    const own = myShowcases?.find((s) => s.groupId === g.id);
    const card = myCards?.some((c) => c.groupId === g.id);
    const parts = [own ? t('Schaufenster') : null, card ? t('Deine Visitenkarte') : null].filter(Boolean);
    const members = g.members.length === 1 ? t('1 Mitglied') : t('{members} Mitglieder', { members: g.members.length });
    // Gesucht wird im Namen der Gruppe und in der Unterzeile; die Zeile öffnet den Feed der Gruppe
    return groupRowIf(null, {
      key: g.id,
      title: g.name,
      description: parts.length ? parts.join(', ') : members,
      leading: <Icon name={own ? 'village' : 'behausung'} size={ROW_ICON} color={color.accountCards.ink} />,
      background: own ? color.accountCards.showcase : color.accountCards.friendship[1],
      onPress: () => router.push(groupFeedHref(g, groups)),
    });
  };
  const groupsRow = (key: string, count: number) =>
    groupRowIf('gruppen', {
      key,
      title: 'Meine Gruppen',
      description: count === 0 ? 'Gründen oder beitreten' : count === 1 ? '1 Gruppe' : t('{groups} Gruppen', { groups: count }),
      leading: <Icon name="behausung" size={ROW_ICON} color={color.accountCards.ink} />,
      background: color.accountCards.friendship[1],
      onPress: () => router.push('/groups'),
    });
  // Am Desktop stehen Gruppen in der Seitenleiste (siehe oben), hier dann nur Schaufenster und Karten wie bisher.
  // Bei einer Suche steht jede passende Gruppe einzeln da, auch über FEW_GROUPS, dazu die Zeile zur Liste, wenn sie passt.
  const groupsHere = groupsShown && !desktop;
  const foundedRows = groupsHere && founded.length > 0 && founded.length <= FEW_GROUPS;
  const ownSection = [
    ...(groupsHere ? (foundedRows ? founded.map(groupRow) : [groupsRow('gruppen', founded.length)]) : []),
    ...(groupsHere && searching && !foundedRows ? founded.map(groupRow) : []),
    // Noch kein Schaufenster: die Zeile mit der Erklärung; sonst die Listen, wenn die Gruppen nicht einzeln dastehen
    ...(showcase && (!ownShowcases || !foundedRows) ? [showcaseRow] : []),
    ...(showcase && !foundedRows && ownShowcases ? [cardsRow] : []),
  ].filter(Boolean);
  const memberSection = groupsHere && joined.length > 0
    ? [
        ...(joined.length <= FEW_GROUPS ? joined.map(groupRow) : [groupsRow('mitglied', joined.length)]),
        ...(searching && joined.length > FEW_GROUPS ? joined.map(groupRow) : []),
      ].filter(Boolean)
    : [];

  /**
   * Was man mit dem eigenen Profil tun kann, als drei Zeilen unter dem Kopf (Maria, 21.12.2026: „Edit this Profile >,
   * Show Profile as others see it >, Switch Profile to Cat The Cäptn >“). Jede Zeile sagt, was ein Tippen tut; der
   * Pfeil steht nach dem Wort. Eine Wechselzeile je weiterem Konto auf dem Gerät, ein Tippen wechselt ohne Passwort
   * (Daria, 2026-11-30). Der Name des Kontos ist abgesetzt wie in „Deine {name} Gruppe“ (`nameFont`).
   */
  // Bei einer Suche bleibt eine Handlung, wenn sie passt; passt nur ihre Seite (`page`), steht die Fundstelle darunter
  const profileAction = (key: string, label: ReactNode, onPress: () => void, a11y: string, dimmed = false, page: string | null = null) => {
    const m = rowMatch(page, [a11y]);
    if (m === false) return null;
    const line = (
      <>
        <Text style={styles.actionText} noTranslate>
          {label}
        </Text>
        <Icon name="chevron-right" size={ACTION_ICON} color={color.icon.trail ?? color.text.secondary} />
      </>
    );
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityLabel={typeof m === 'string' ? `${a11y}, ${m}` : a11y}
        disabled={!!switching}
        onPress={onPress}
        style={({ pressed }) => [typeof m === 'string' ? styles.actionFound : styles.action, (pressed || dimmed) && { opacity: 0.5 }]}
      >
        {typeof m === 'string' ? (
          <>
            <View style={styles.actionLine}>{line}</View>
            <Text style={styles.actionNote} numberOfLines={1} noTranslate>
              {words.length ? <Marked text={m} marks={words} /> : m}
            </Text>
          </>
        ) : (
          line
        )}
      </Pressable>
    );
  };
  const switchLabel = (name: string) => {
    const label = t('Zum Profil {name} wechseln');
    const at = label.indexOf('{name}');
    if (at < 0) return label;
    return (
      <>
        {label.slice(0, at)}
        <Text style={styles.actionName} noTranslate>{name}</Text>
        {label.slice(at + '{name}'.length)}
      </>
    );
  };

  const headerFound = !searching || rowMatch(null, [profile.handle || me.name, salutation(profile), profile.kiez]) === true;
  const profileActions = [
    profileAction('bearbeiten', t('Dieses Profil bearbeiten'), () => router.push('/account/profile'), t('Dieses Profil bearbeiten'), false, 'profil-bearbeiten'),
    profileAction(
      'ansehen',
      t('Profil so ansehen, wie andere es sehen'),
      () => router.push({ pathname: '/user/[id]', params: { id: me.id } }),
      t('Profil so ansehen, wie andere es sehen'),
      false,
      'profil-ansehen',
    ),
    ...otherAccounts.map((a) => {
      const name = a.name || t('Weiteres Konto');
      return profileAction(
        a.userId,
        switching === a.userId ? t('Wird gewechselt …') : switchLabel(name),
        () => switchTo(a.userId),
        t('Zum Profil {name} wechseln', { name }),
        !!switching && switching !== a.userId,
      );
    }),
  ].filter(Boolean);
  const cardRow = showcase
    ? rowIf('visitenkarte', {
        label: 'Deine persönliche Visitenkarte (ohne Gruppe)',
        leading: <Icon name="business-card" size={ROW_ICON} />,
        onPress: () =>
          personalCard === undefined
            ? router.push('/visitenkarten')
            : router.push({ pathname: '/visitenkarten/[id]', params: { id: personalCard ?? 'neu' } }),
      })
    : null;
  const profileSection = [headerFound && searching ? 'kopf' : null, ...profileActions, cardRow].filter(Boolean);
  const contactsRow = groupRowIf('kontakte', {
    title: 'Meine Kontakte',
    description: friendRequests ? t('{n, plural, one {# Anfrage} other {# Anfragen}}', { n: friendRequests }) : 'Einladen, Freund:innen, Gesperrt',
    leading: <Icon name="friends" size={ROW_ICON} color={color.accountCards.ink} />,
    background: color.accountCards.friendship[0],
    onPress: () => router.push('/account/friends'),
  });
  const appRows = [
    // Funktionen an- und abschalten (Daria, 24.10.2026), einzeilig als Zahl (Daria, 2026-11-17); Name wie die Seite „Funktionen“ statt „Meine Features“ (2026-11-29)
    groupRowIf('funktionen', {
      title: 'Funktionen',
      description: functions ? t('{on} von {all} an', { on: functions.on, all: functions.all }) : ' ',
      leading: <Icon name="switch" size={ROW_ICON} color={color.accountCards.ink} />,
      background: color.accountCards.functional[0],
      onPress: () => router.push('/account/features'),
    }),
    // Benachrichtigungen auch hier, neben Funktionen (Maria, 2026-12-21: „gerne auch noch mal unter App“); die Zeile
    // unter Einstellungen bleibt. Glocke seit 2026-12-21 als eigenes Icon in Kiez und Klartext, Phosphor nur in Mono.
    groupRowIf('benachrichtigungen', {
      title: 'Benachrichtigungen',
      description: profile.push ? 'Push an' : 'Push aus',
      leading: <Icon name="bell" size={ROW_ICON} color={color.accountCards.ink} />,
      background: color.accountCards.functional[1],
      onPress: () => router.push('/account/notifications'),
    }),
    // Tour mit Fragezeichen, Beispiele zum Ausprobieren (Daria, 31.10.2026)
    groupRowIf('tour', {
      title: 'Wie funktioniert KiezCoins?',
      description: 'Beispiele zum Ausprobieren',
      leading: <Icon name="questionmark" size={ROW_ICON} color={color.accountCards.ink} />,
      background: color.accountCards.functional[2],
      onPress: () => router.push('/tour'),
    }),
  ].filter(Boolean);
  const lookRows = [
    groupRowIf('sprache', {
      title: 'Sprache',
      description: languageName,
      leading: <Icon name="language" size={ROW_ICON} color={color.accountCards.ink} />,
      background: color.accountCards.functional[0],
      onPress: () => router.push('/account/language'),
    }),
    // Look wählen: Kiez, Light-Modus, Mono (Daria, 2026-11-25)
    groupRowIf('look', {
      title: 'Look',
      description: lookName(appLook.look),
      leading: <Icon name="look" size={ROW_ICON} color={color.accountCards.ink} />,
      background: color.accountCards.functional[1],
      onPress: () => router.push('/account/look'),
    }),
  ].filter(Boolean);
  const settingsRows = [
    // Dieselbe Seite wie die Zeile unter „App“; bei einer Suche steht sie nur einmal da, dort
    searching ? null : rowIf('benachrichtigungen', { label: 'Benachrichtigungen', value: profile.push ? 'Push an' : 'Push aus', onPress: () => router.push('/account/notifications') }),
    rowIf('zahlungsdaten', { label: 'Zahlungsdaten', value: payoutValue, onPress: () => router.push('/account/payout') }),
    rowIf('umfrage', { label: 'Umfrage', value: '7 Fragen zur App', onPress: () => setSurvey(true) }),
    // FAQ zur Privatheit (Daria, 03.12.2026)
    rowIf('privatheit', { label: 'Wer sieht was?', value: 'Fragen zur Privatheit', onPress: () => router.push('/account/privatheit') }),
    rowIf('support', { label: 'Support', value: 'Frage oder Problem', onPress: () => router.push('/account/support') }),
    // Installierte Version, Updates und neue APK (Daria, 2026-11-10)
    rowIf('version', { label: 'App-Version', value: installedVersionLabel(), onPress: () => router.push('/account/version') }),
    rowIf('blockiert', {
      label: 'Blockierte Personen',
      value: blockedIds.length === 0 ? 'Niemand' : t('{blockedIds} blockiert', { blockedIds: blockedIds.length }),
      onPress: () => router.push({ pathname: '/account/friends', params: { reiter: 'gesperrt' } }),
    }),
    // Ob jemand aus dem Team Deine Daten abgerufen hat (Daria, 27.10.2026)
    rowIf('datenabrufe', { label: 'Abrufe Deiner Daten', value: 'Durchs Team', onPress: () => router.push('/account/data-access') }),
    moderator ? rowIf(null, { label: 'Moderation', value: 'Meldungen prüfen', onPress: () => router.push('/moderation') }) : null,
    moderator ? rowIf(null, { label: 'Umfrage-Ergebnis', value: 'Antworten zählen', onPress: () => router.push('/account/survey/results') }) : null,
    moderator ? rowIf(null, { label: 'Texte', value: 'Buttons, Kater, Rechtstexte', onPress: () => router.push('/texts') }) : null,
  ].filter(Boolean);
  const accountRows = [
    rowIf('zugangsdaten', { label: 'Zugangsdaten', value: hasPassword ? 'E-Mail und Passwort' : 'Passwort fehlt noch', onPress: () => router.push('/account/credentials') }),
    // Weiteres Konto anmelden, danach Wechsel ohne Passwort (Daria, 2026-11-30)
    canAddAccount
      ? rowIf(null, { label: 'Konto hinzufügen', value: 'Wechsel ohne Passwort', onPress: () => router.push({ pathname: '/onboarding/email', params: { konto: 'neu' } }) })
      : null,
    rowIf(null, { label: 'Abmelden', onPress: toStart }),
    rowIf('pausieren', { label: 'Konto 3 Monate pausieren', onPress: () => router.push('/account/pause') }),
    rowIf('loeschen', { label: 'Konto löschen', tone: 'danger', onPress: () => router.push('/account/delete') }),
  ].filter(Boolean);
  const legalRows = [
    rowIf('recht-regeln', { label: 'Community-Regeln', onPress: () => router.push('/legal/regeln') }),
    rowIf('recht-impressum', { label: 'Impressum', onPress: () => router.push('/legal/impressum') }),
    rowIf('recht-datenschutz', { label: 'Datenschutz', onPress: () => router.push('/legal/datenschutz') }),
    rowIf('recht-bedingungen', { label: 'Nutzungsbedingungen', value: 'Testphase', onPress: () => router.push('/legal/bedingungen') }),
  ].filter(Boolean);
  const anyRow =
    profileSection.length + ownSection.length + memberSection.length + appRows.length + lookRows.length + settingsRows.length + accountRows.length + legalRows.length > 0 ||
    !!contactsRow ||
    !!activityRow ||
    !!postsRow;

  return (
    <SubScreen
      title="Dein Konto"
      navigation="back"
      onLeadingPress={goBack}
      search={{
        open: searchOpen,
        onOpenChange: (open) => {
          setSearchOpen(open);
          if (!open) setQuery('');
        },
        value: query,
        onChangeText: setQuery,
        placeholder: t('„Dein Konto“ durchsuchen'),
      }}
      // Untere Leiste bleibt sichtbar, das Menü ist markiert (Daria, 2026-11-11)
      tabBar={
        <PageSlideProvider value={slide.leave}>
          <TabBar active="menu" onFeedPress={() => router.dismissTo(feedHref({ reiter: 'standard' }))} onMenuPress={() => {}} />
        </PageSlideProvider>
      }
    >
      <Animated.View style={[styles.slide, slide.style]} {...slide.panHandlers}>
      {/* Abschnitte wie auf „Funktionen“: ein Rahmen für alle Einstellungsseiten (SettingsSections, Daria, 2026-12-02) */}
      <SettingsSections>
      {/* Der Kater spricht oben wie in „Was Du so machst“ (Daria, 2026-11-28). Zu ihm führt kein Tipp mehr von hier:
          Sein Gespräch steht in den Chats (Maria Arkadieff, 2026-12-23, „Ja“ zu: der Weg über das Menü fällt weg). */}
      {!oneGroup && catSaying && !searching ? <Text style={styles.saying}>{catSaying}</Text> : null}
      {/* Ansehen als ruhige Liste statt vier umrandeter Knöpfe (Daria, 2026-11-28). Das eigene Profil so, wie andere
          es sehen, und die Karte ohne Gruppe. */}
      {profileSection.length || !searching ? (
      <FieldGroup heading label="So sehen Dich andere">
        {/* Kopfbereich ohne Karte (Daria, 2026-11-17), seit 21.12.2026 unter der ersten Überschrift (Maria: „How others
            see you als erste Überschrift. Danach schon den großen Block hier“). Darunter die Handlungen am Profil.
            Bei einer Suche steht der Kopf nur, wenn der Name passt. */}
        {headerFound ? (
          <ProfileHeader
            user={me}
            name={profile.handle || me.name}
            details={[salutation(profile), profile.kiez ?? 'Kiez noch nicht festgelegt']}
            onPress={() => router.push('/account/profile')}
          />
        ) : null}
        {profileActions.length ? <View style={styles.actions}>{profileActions}</View> : null}
        {/* „Mein Profil“ steckt seit 21.12.2026 in „Profil so ansehen, wie andere es sehen“ unter dem Kopf.
            Nur die eigene Karte ohne Gruppe (Daria, 02.12.2026); der Name sagt das (Maria, 20.12.2026). Karten zu einer
            Gruppe stehen bei ihrer Gruppe. Auch am Desktop (Maria, 21.12.2026: „wo ist meine Business Card?“): Die
            Seitenleiste führt nur zur Liste aller Karten, nicht zu dieser. */}
        {cardRow ? <NavList>{cardRow}</NavList> : null}
      </FieldGroup>
      ) : null}
      {/* Reihenfolge (Maria, 20.12.2026): Gruppen, die Du gegründet hast, Gruppen, in denen Du Mitglied bist, Kontakte;
          danach „Du in KiezCoins“ und die App */}
      {ownSection.length ? (
        <FieldGroup heading label="Gruppen und Schaufenster, die Du gegründet hast">
          <NavGroup>{ownSection}</NavGroup>
        </FieldGroup>
      ) : null}
      {memberSection.length ? (
        <FieldGroup heading label="Du bist Mitglied">
          <NavGroup>{memberSection}</NavGroup>
        </FieldGroup>
      ) : null}
      {contactsRow ? (
        <FieldGroup heading label="Deine Kontakte">
          <NavGroup>{contactsRow}</NavGroup>
        </FieldGroup>
      ) : null}
      {/* Gruppen nach dem Farbcode der App (Daria, 2026-11-17) */}
      {activityRow || postsRow ? (
        <FieldGroup heading label="Du in KiezCoins">
          {oneGroup ? (
            <NavGroup>
              {activityRow}
              {postsRow}
            </NavGroup>
          ) : (
            <>
              {activityRow ? <NavGroup>{activityRow}</NavGroup> : null}
              {postsRow ? <NavGroup>{postsRow}</NavGroup> : null}
            </>
          )}
        </FieldGroup>
      ) : null}
      {appRows.length ? (
        <FieldGroup heading label="App">
          <NavGroup>{appRows}</NavGroup>
        </FieldGroup>
      ) : null}
      {/* Sprache und Look als eigener Abschnitt, damit beide im Sprungmenü stehen (Daria, 02.12.2026) */}
      {lookRows.length ? (
        <FieldGroup heading label="Sprache & Look">
          <NavGroup>{lookRows}</NavGroup>
        </FieldGroup>
      ) : null}
      {settingsRows.length ? (
        <FieldGroup heading label="Einstellungen">
          <NavList>{settingsRows}</NavList>
        </FieldGroup>
      ) : null}
      {accountRows.length ? (
        <FieldGroup heading label="Konto">
          <NavList>{accountRows}</NavList>
        </FieldGroup>
      ) : null}
      {legalRows.length ? (
        <FieldGroup heading label="Rechtliches">
          <NavList>{legalRows}</NavList>
        </FieldGroup>
      ) : null}
      {searching && !anyRow ? <Notice message={t('Nichts in „Dein Konto“ passt zu Deiner Suche.')} /> : null}
      </SettingsSections>
      </Animated.View>
      <SurveyOverlay visible={survey} onClose={() => setSurvey(false)} />
    </SubScreen>
  );
}

/**
 * Texte der Seiten, die „Dein Konto“ öffnet, in der Sprache der App. Die Seiten aus dem Code stehen in
 * src/data/kontoSuche.json (scripts/konto-suche.mjs). Die Fragen zur Privatheit und die Rechtstexte kommen direkt aus
 * ihren Quellen, damit sie nicht doppelt in der App liegen.
 */
function accountPages(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [page, list] of Object.entries(pageTexts as Record<string, string[]>)) out[page] = list.map((x) => t(x));
  const faq = PRIVACY_FAQ.flatMap((section) => [section.heading, ...section.items.flatMap((item) => [item.question, item.answer])]);
  out.privatheit = [...(out.privatheit ?? []), ...faq.map((x) => t(x))];
  for (const id of Object.keys(legalDocs) as LegalDocId[]) {
    const doc = legalDocs[id];
    out[`recht-${id}`] = [doc.intro, ...doc.sections.flatMap((x) => [x.heading, ...x.paragraphs])].filter((x): x is string => !!x).map((x) => t(x));
  }
  return out;
}

/** Bis zu so vielen Gruppen je Abschnitt steht jede als eigene Zeile, darüber eine Zeile zur Liste (Maria, 20.12.2026) */
const FEW_GROUPS = 3;

/** Icons in den Zeilen der Kontoseite, 24 pt hoch */
const ROW_ICON = 16;
/** Pfeil hinter den Handlungen am Profil, so groß wie die Schrift */
const ACTION_ICON = 16;

const styles = themed(() => StyleSheet.create({
  saying: { ...text.saying, color: color.text.primary },
  // Handlungen am Profil: untereinander, jede Zeile so breit wie ihr Text, damit nur Wort und Pfeil antippbar sind
  // 30 bis zur Visitenkarte, etwa wie zwischen Blöcken auf Einstellungsseiten (8 Lücke + 6 Polster + 16; Maria, 21.12.2026: „Space“)
  actions: { alignItems: 'flex-start', marginBottom: space[16] },
  // Zwischen den Zeilen minimal enger als 16 (Maria, 21.12.2026: „minimal weniger space“): 6 oben und unten
  action: { flexDirection: 'row', alignItems: 'center', gap: space[8], paddingVertical: space[4] },
  actionText: { ...text.body, color: color.text.primary, flexShrink: 1 },
  // Mit Fundstelle der Suche: Handlung und darunter die Stelle, in der Schrift der Unterzeilen (`NavGroupRow`)
  actionFound: { gap: space[2], paddingVertical: space[4] },
  actionLine: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  actionNote: { ...text.bodySm, color: color.text.secondary },
  actionName: { fontFamily: nameFont(text.body.fontFamily) },
  // Derselbe Abstand wie im Inhalt von SubScreen, die Hülle für das Wischen nimmt ihn sonst weg
  slide: { gap: space[16] },
  // Kater der Bildmarke größer als sein gelbgrüner Kreis, der Kreis schneidet Ohren und Unterkante ab
  // Rund und beschnitten wie jedes Avatar (Daria, 2026-12-02: „sauberes Avatar im Kreis“)
  // Etwas Abstand nach oben, der Kater steht allein
}));
