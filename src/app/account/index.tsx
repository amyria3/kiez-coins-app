import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, Animated, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SvgXml } from 'react-native-svg';

import { FieldGroup, SettingsSections } from '../../components/Content';
import { CrownIcon } from '../../components/icons/Brand';
import { Icon } from '../../components/icons/Icon';
import { phXml } from '../../components/icons/phosphor';

import { NavGroup, NavGroupRow, NavList, NavRow, ProfileHeader } from '../../components/Rows';
import { katerRingSvg } from '../../components/icons/katerAvatarSvg';
import { SubScreen } from '../../components/Screen';
import { TabBar } from '../../components/TabBar';
import { SurveyOverlay } from '../../components/SurveyOverlay';
import { salutation } from '../../data/format';
import { katerSaying } from '../../data/kater';
import { useAuth } from '../../data/auth';
import { upsertAccount } from '../../lib/accountVault';
import { isModerator, loadFriends } from '../../data/remote';
import { useCurrentUser, useStore } from '../../data/store';
import { themed, color, nameFont, space, text } from '../../theme/tokens';
import { Text } from '../../components/T';
import { getLanguage, getLanguageChoice, languages, t } from '../../data/texts';
import { useLook, appLook, lookName } from '../../theme/look';
import { useModes } from '../../data/features';
import { useFunctionCount } from '../../components/FeatureSwitches';
import { useGoBack } from '../../lib/goBack';
import { useMyShowcases, useShowcaseOffered, type TeamCardPerson } from '../../data/showcase';
import { loadMyCards } from '../../data/teamCards';
import type { Group } from '../../data/types';
import { installedVersionLabel } from '../../data/appRelease';
import { PageSlideProvider, usePageSlide } from '../../lib/pageSlide';
import { useDesktop } from '../../theme/layout';
import { feedHref, groupFeedHref } from '../../lib/feedLink';

/** Route `account` (Push, aus dem Burger-Menü im Feed). Figma: `account`, `account--edit-*`. */
export default function Account() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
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
    if (failure) Alert.alert(t('Wechsel klappt gerade nicht'), failure);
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
    // Weiteres Konto auf dem Gerät: Die App wechselt dorthin (2026-11-30)
    const switched = await signOut();
    router.dismissAll();
    router.replace(switched ? '/feed' : '/onboarding/welcome');
  };

  // Kiez: eigene Karten für Aktivität, Posts und Schaufenster. Mono: jeder Bereich eine Gruppe, Zeilen durch
  // Trennlinien getrennt, ohne graue Fläche (Daria, 2026-11-27: „Manchmal mit, manchmal ohne Trennlinie“)
  const oneGroup = !!color.accountCards.divider;
  const activityRow = (
    <NavGroupRow
      title="Meine Aktivität"
      description="Geschafft, Ziele und Gruppen"
      leading={<CrownIcon height={24} fill={color.accountCards.ink} />}
      background={color.accountCards.activity}
      onPress={() => router.push('/me')}
    />
  );
  const postsRow = (
    <NavGroupRow
      title="Meine Posts"
      description="Entwürfe, offen, geschlossen"
      leading={<Icon name="ship" size={ROW_ICON} color={color.accountCards.ink} />}
      background={color.accountCards.posts}
      onPress={() => router.push('/manage')}
    />
  );

  /**
   * Wie die Nachbarzeilen „Meine Kontakte“ und „Meine Gruppen“ (Daria, 02.12.2026: „wieso nicht my showcases?“): Der Titel
   * folgt der Zahl wie der Eintrag in der Seitenleiste (DesktopNav, „Dein/Deine Schaufenster“), die Unterzeile zeigt die
   * Zahl wie bei den Gruppen. Die Erklärung „Für Laden, Verein oder Club“ steht nur, solange es noch keins gibt. Bis die
   * Liste geladen ist, bleibt die Unterzeile leer, damit die Erklärung nicht kurz aufblitzt (ohne Konto gibt es keine Liste).
   */
  const ownShowcases = myShowcases?.length ?? 0;
  const showcaseRow = (
    <NavGroupRow
      title={ownShowcases > 1 ? 'Meine Schaufenster' : ownShowcases === 1 ? 'Mein Schaufenster' : 'Schaufenster'}
      description={
        ownShowcases
          ? t('{n, plural, one {# Schaufenster} other {# Schaufenster}}', { n: ownShowcases })
          : myShowcases || mode !== 'live'
            ? 'Für Laden, Verein oder Club'
            : undefined
      }
      leading={<Icon name="village" size={ROW_ICON} color={color.accountCards.ink} />}
      background={color.accountCards.showcase}
      onPress={() => router.push('/schaufenster/alle')}
    />
  );
  // Die übrigen Visitenkarten unter den Schaufenstern (Daria, 02.12.2026: „My other business cards under my showcases“):
  // Karten zu einer Gruppe, mit oder ohne Schaufenster, und die Karten der Schaufenster, die Du mit pflegst. Die Zeile
  // führt zur Liste „Deine Visitenkarten“; die persönliche Karte steht oben unter „So sehen Dich andere“.
  const cardsRow = (
    <NavGroupRow
      title="Meine anderen Visitenkarten"
      description="Zu Gruppen und Schaufenstern"
      leading={<Icon name="business-card" size={ROW_ICON} color={color.accountCards.ink} />}
      background={color.accountCards.showcase}
      onPress={() => router.push('/visitenkarten')}
    />
  );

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
    return (
      <NavGroupRow
        key={g.id}
        title={g.name}
        description={parts.length ? parts.join(', ') : members}
        leading={<Icon name={own ? 'village' : 'behausung'} size={ROW_ICON} color={color.accountCards.ink} />}
        background={own ? color.accountCards.showcase : color.accountCards.friendship[1]}
        onPress={() => router.push(groupFeedHref(g, groups))}
      />
    );
  };
  const groupsRow = (count: number) => (
    <NavGroupRow
      title="Meine Gruppen"
      description={count === 0 ? 'Gründen oder beitreten' : count === 1 ? '1 Gruppe' : t('{groups} Gruppen', { groups: count })}
      leading={<Icon name="behausung" size={ROW_ICON} color={color.accountCards.ink} />}
      background={color.accountCards.friendship[1]}
      onPress={() => router.push('/groups')}
    />
  );
  // Am Desktop stehen Gruppen in der Seitenleiste (siehe oben), hier dann nur Schaufenster und Karten wie bisher
  const foundedRows = groupsShown && !desktop && founded.length > 0 && founded.length <= FEW_GROUPS;
  const ownSection = [
    ...(groupsShown && !desktop ? (foundedRows ? founded.map(groupRow) : [<Fragment key="gruppen">{groupsRow(founded.length)}</Fragment>]) : []),
    // Noch kein Schaufenster: die Zeile mit der Erklärung; sonst die Listen, wenn die Gruppen nicht einzeln dastehen
    ...(showcase && (!ownShowcases || !foundedRows) ? [<Fragment key="schaufenster">{showcaseRow}</Fragment>] : []),
    ...(showcase && !foundedRows && ownShowcases ? [<Fragment key="karten">{cardsRow}</Fragment>] : []),
  ];
  const memberRows = groupsShown && !desktop && joined.length > 0;

  /**
   * Was man mit dem eigenen Profil tun kann, als drei Zeilen unter dem Kopf (Maria, 21.12.2026: „Edit this Profile >,
   * Show Profile as others see it >, Switch Profile to Cat The Cäptn >“). Jede Zeile sagt, was ein Tippen tut; der
   * Pfeil steht nach dem Wort. Eine Wechselzeile je weiterem Konto auf dem Gerät, ein Tippen wechselt ohne Passwort
   * (Daria, 2026-11-30). Der Name des Kontos ist abgesetzt wie in „Deine {name} Gruppe“ (`nameFont`).
   */
  const profileAction = (key: string, label: ReactNode, onPress: () => void, a11y: string, dimmed = false) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      disabled={!!switching}
      onPress={onPress}
      style={({ pressed }) => [styles.action, (pressed || dimmed) && { opacity: 0.5 }]}
    >
      <Text style={styles.actionText} noTranslate>
        {label}
      </Text>
      <Icon name="chevron-right" size={ACTION_ICON} color={color.icon.trail ?? color.text.secondary} />
    </Pressable>
  );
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

  return (
    <SubScreen
      title="Dein Konto"
      navigation="back"
      onLeadingPress={goBack}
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
      {/* Der Kater spricht oben wie in „Was Du so machst“, ein Tipp führt zu seinen Sprüchen (Daria, 2026-11-28).
          Mono behält die Zeile „Auf eine Frotzerei“ weiter unten. */}
      {!oneGroup && catSaying ? <Text style={styles.saying} onPress={() => router.push('/cat')}>{catSaying}</Text> : null}
      {/* Ansehen als ruhige Liste statt vier umrandeter Knöpfe (Daria, 2026-11-28). Das eigene Profil so, wie andere
          es sehen, und die Karte ohne Gruppe. */}
      <FieldGroup heading label="So sehen Dich andere">
        {/* Kopfbereich ohne Karte (Daria, 2026-11-17), seit 21.12.2026 unter der ersten Überschrift (Maria: „How others
            see you als erste Überschrift. Danach schon den großen Block hier“). Darunter die Handlungen am Profil. */}
        <ProfileHeader
          user={me}
          name={profile.handle || me.name}
          details={[salutation(profile), profile.kiez ?? 'Kiez noch nicht festgelegt']}
          onPress={() => router.push('/account/profile')}
        />
        <View style={styles.actions}>
          {profileAction('bearbeiten', t('Dieses Profil bearbeiten'), () => router.push('/account/profile'), t('Dieses Profil bearbeiten'))}
          {profileAction(
            'ansehen',
            t('Profil so ansehen, wie andere es sehen'),
            () => router.push({ pathname: '/user/[id]', params: { id: me.id } }),
            t('Profil so ansehen, wie andere es sehen'),
          )}
          {otherAccounts.map((a) => {
            const name = a.name || t('Weiteres Konto');
            return profileAction(
              a.userId,
              switching === a.userId ? t('Wechselt …') : switchLabel(name),
              () => switchTo(a.userId),
              t('Zum Profil {name} wechseln', { name }),
              !!switching && switching !== a.userId,
            );
          })}
        </View>
        <NavList>
          {/* „Mein Profil“ steckt seit 21.12.2026 in „Profil so ansehen, wie andere es sehen“ unter dem Kopf.
              Nur die eigene Karte ohne Gruppe (Daria, 02.12.2026); der Name sagt das (Maria, 20.12.2026). Karten zu einer
              Gruppe stehen bei ihrer Gruppe. Auch am Desktop (Maria, 21.12.2026: „wo ist meine Business Card?“): Die
              Seitenleiste führt nur zur Liste aller Karten, nicht zu dieser. */}
          {showcase ? (
            <NavRow
              label="Deine persönliche Visitenkarte (ohne Gruppe)"
              leading={<Icon name="business-card" size={ROW_ICON} />}
              onPress={() =>
                personalCard === undefined
                  ? router.push('/visitenkarten')
                  : router.push({ pathname: '/visitenkarten/[id]', params: { id: personalCard ?? 'neu' } })
              }
            />
          ) : null}
        </NavList>
      </FieldGroup>
      {/* Reihenfolge (Maria, 20.12.2026): Gruppen, die Du gegründet hast, Gruppen, in denen Du Mitglied bist, Kontakte;
          danach „Du on KiezCoins“ und die App */}
      {ownSection.length ? (
        <FieldGroup heading label="Gruppen und Schaufenster, die Du gegründet hast">
          <NavGroup>{ownSection}</NavGroup>
        </FieldGroup>
      ) : null}
      {memberRows ? (
        <FieldGroup heading label="Du bist Mitglied">
          <NavGroup>{joined.length <= FEW_GROUPS ? joined.map(groupRow) : groupsRow(joined.length)}</NavGroup>
        </FieldGroup>
      ) : null}
      <FieldGroup heading label="Deine Kontakte">
        <NavGroup>
          <NavGroupRow
            title="Meine Kontakte"
            description={
              friendRequests
                ? t('{n, plural, one {# Anfrage} other {# Anfragen}}', {
                    n: friendRequests,
                  })
                : 'Einladen, Freund:innen, Gesperrt'
            }
            leading={<Icon name="friends" size={ROW_ICON} color={color.accountCards.ink} />}
            background={color.accountCards.friendship[0]}
            onPress={() => router.push('/account/friends')}
          />
        </NavGroup>
      </FieldGroup>
      {/* Gruppen nach dem Farbcode der App (Daria, 2026-11-17) */}
      <FieldGroup heading label="Du on KiezCoins">
        {oneGroup ? (
          <NavGroup>
            {desktop ? null : activityRow}
            {postsRow}
          </NavGroup>
        ) : (
          <>
            {desktop ? null : <NavGroup>{activityRow}</NavGroup>}
            <NavGroup>{postsRow}</NavGroup>
          </>
        )}
      </FieldGroup>
      <FieldGroup heading label="App">
        <NavGroup>
          {/* Funktionen an- und abschalten (Daria, 24.10.2026), einzeilig als Zahl (Daria, 2026-11-17); Name wie die Seite „Funktionen“ statt „Meine Features“ (2026-11-29) */}
          <NavGroupRow
            title="Funktionen"
            description={functions ? t('{on} von {all} an', { on: functions.on, all: functions.all }) : ' '}
            leading={<Icon name="switch" size={ROW_ICON} color={color.accountCards.ink} />}
            background={color.accountCards.functional[0]}
            onPress={() => router.push('/account/features')}
          />
          {/* Benachrichtigungen auch hier, neben Funktionen (Maria, 2026-12-21: „gerne auch noch mal unter App“); die Zeile
              unter Einstellungen bleibt. Glocke von Phosphor, solange es kein eigenes Icon gibt: als Linie wie die Icons
              in Kiez und Mono, gefüllt nur im Look Light. */}
          <NavGroupRow
            title="Benachrichtigungen"
            description={profile.push ? 'Push an' : 'Push aus'}
            leading={<SvgXml xml={phXml('bell', color.accountCards.ink, !appLook.isMono && !appLook.isKlartext)} width={BELL_ICON} height={BELL_ICON} />}
            background={color.accountCards.functional[1]}
            onPress={() => router.push('/account/notifications')}
          />
          {/* Tour mit Fragezeichen, Beispiele zum Ausprobieren (Daria, 31.10.2026) */}
          <NavGroupRow
            title="Wie geht KiezCoins"
            description="Beispiele zum Ausprobieren"
            leading={<Icon name="questionmark" size={ROW_ICON} color={color.accountCards.ink} />}
            background={color.accountCards.functional[2]}
            onPress={() => router.push('/tour')}
          />
        </NavGroup>
      </FieldGroup>
      {/* Sprache und Look als eigener Abschnitt, damit beide im Sprungmenü stehen (Daria, 02.12.2026) */}
      <FieldGroup heading label="Sprache & Look">
        <NavGroup>
          <NavGroupRow
            title="Sprache"
            description={languageName}
            leading={<Icon name="language" size={ROW_ICON} color={color.accountCards.ink} />}
            background={color.accountCards.functional[0]}
            onPress={() => router.push('/account/language')}
          />
          {/* Look wählen: Kiez, Light-Modus, Mono (Daria, 2026-11-25) */}
          <NavGroupRow
            title="Look"
            description={lookName(appLook.look)}
            leading={<Icon name="look" size={ROW_ICON} color={color.accountCards.ink} />}
            background={color.accountCards.functional[1]}
            onPress={() => router.push('/account/look')}
          />
        </NavGroup>
      </FieldGroup>
      {/* Mono: Der Kater steht allein, in der Farbe seiner Sprechblase (Daria, 2026-11-17); der runde Kater wie überall (2026-12-20) */}
      {oneGroup ? (
      <View style={styles.catGap}>
        <NavGroup>
          <NavGroupRow
            title="Auf eine Frotzerei"
            description="Sprüche"
            leading={
              <SvgXml xml={katerRingSvg()} width={40} height={40} />
            }
            background={color.accountCards.cat}
            onPress={() => router.push('/cat')}
          />
        </NavGroup>
      </View>
      ) : null}
      <FieldGroup heading label="Einstellungen">
        <NavList>
          <NavRow label="Benachrichtigungen" value={profile.push ? 'Push an' : 'Push aus'} onPress={() => router.push('/account/notifications')} />
          <NavRow label="Zahlungsdaten" value={payoutValue} onPress={() => router.push('/account/payout')} />
          <NavRow label="Umfrage" value="7 Fragen zur App" onPress={() => setSurvey(true)} />
          {/* FAQ zur Privatheit (Daria, 03.12.2026) */}
          <NavRow label="Wer sieht was?" value="Fragen zur Privatheit" onPress={() => router.push('/account/privatheit')} />
          <NavRow label="Support" value="Frage oder Problem" onPress={() => router.push('/account/support')} />
          {/* Installierte Version, Updates und neue APK (Daria, 2026-11-10) */}
          <NavRow label="App-Version" value={installedVersionLabel()} onPress={() => router.push('/account/version')} />
          <NavRow
            label="Blockierte Personen"
            value={blockedIds.length === 0 ? 'Niemand' : t('{blockedIds} blockiert', { blockedIds: blockedIds.length })}
            onPress={() => router.push({ pathname: '/account/friends', params: { reiter: 'gesperrt' } })}
          />
          {/* Ob jemand aus dem Team Deine Daten abgerufen hat (Daria, 27.10.2026) */}
          <NavRow label="Abrufe Deiner Daten" value="Durchs Team" onPress={() => router.push('/account/data-access')} />
          {moderator ? <NavRow label="Moderation" value="Meldungen prüfen" onPress={() => router.push('/moderation')} /> : null}
          {moderator ? <NavRow label="Umfrage-Ergebnis" value="Antworten zählen" onPress={() => router.push('/account/survey/results')} /> : null}
          {moderator ? <NavRow label="Texte" value="Buttons, Kater, Rechtstexte" onPress={() => router.push('/texts')} /> : null}
        </NavList>
      </FieldGroup>
      <FieldGroup heading label="Konto">
        <NavList>
          <NavRow
            label="Zugangsdaten"
            value={hasPassword ? 'E-Mail und Passwort' : 'Passwort fehlt noch'}
            onPress={() => router.push('/account/credentials')}
          />
          {/* Weiteres Konto anmelden, danach Wechsel ohne Passwort (Daria, 2026-11-30) */}
          {canAddAccount ? (
            <NavRow label="Konto hinzufügen" value="Wechsel ohne Passwort" onPress={() => router.push({ pathname: '/onboarding/email', params: { konto: 'neu' } })} />
          ) : null}
          <NavRow label="Abmelden" onPress={toStart} />
          <NavRow label="Konto 3 Monate pausieren" onPress={() => router.push('/account/pause')} />
          <NavRow label="Konto löschen" tone="danger" onPress={() => router.push('/account/delete')} />
        </NavList>
      </FieldGroup>
      <FieldGroup heading label="Rechtliches">
        <NavList>
          <NavRow label="Community-Regeln" onPress={() => router.push('/legal/regeln')} />
          <NavRow label="Impressum" onPress={() => router.push('/legal/impressum')} />
          <NavRow label="Datenschutz" onPress={() => router.push('/legal/datenschutz')} />
          <NavRow label="Nutzungsbedingungen" value="Testphase" onPress={() => router.push('/legal/bedingungen')} />
        </NavList>
      </FieldGroup>
      </SettingsSections>
      </Animated.View>
      <SurveyOverlay visible={survey} onClose={() => setSurvey(false)} />
    </SubScreen>
  );
}

/** Bis zu so vielen Gruppen je Abschnitt steht jede als eigene Zeile, darüber eine Zeile zur Liste (Maria, 20.12.2026) */
const FEW_GROUPS = 3;

/** Icons in den Zeilen der Kontoseite, 24 pt hoch */
const ROW_ICON = 16;
/** Phosphor zeichnet mit Rand im Quadrat; so wirkt die Glocke so groß wie Darias Icons daneben */
const BELL_ICON = 22;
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
  actionName: { fontFamily: nameFont(text.body.fontFamily) },
  // Derselbe Abstand wie im Inhalt von SubScreen, die Hülle für das Wischen nimmt ihn sonst weg
  slide: { gap: space[16] },
  // Kater der Bildmarke größer als sein gelbgrüner Kreis, der Kreis schneidet Ohren und Unterkante ab
  // Rund und beschnitten wie jedes Avatar (Daria, 2026-12-02: „sauberes Avatar im Kreis“)
  // Etwas Abstand nach oben, der Kater steht allein
  catGap: { marginTop: space[8] },
}));
