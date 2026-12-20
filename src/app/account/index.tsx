import { useCallback, useEffect, useState } from 'react';
import { Alert, Animated, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SvgXml } from 'react-native-svg';

import { FieldGroup, SettingsSections } from '../../components/Content';
import { CrownIcon } from '../../components/icons/Brand';
import { Icon } from '../../components/icons/Icon';

import { NavGroup, NavGroupRow, NavList, NavRow, ProfileHeader } from '../../components/Rows';
import { Avatar } from '../../components/AuthorRow';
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
import { useMyShowcases, useShowcaseOffered } from '../../data/showcase';
import { loadMyCards } from '../../data/teamCards';
import { installedVersionLabel } from '../../data/appRelease';
import { PageSlideProvider, usePageSlide } from '../../lib/pageSlide';
import { useDesktop } from '../../theme/layout';
import { feedHref } from '../../lib/feedLink';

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
   * Formular zum Anlegen. Karten zu einer Gruppe erreicht man über deren Schaufenster (TeamCards, `meine-karte`).
   * undefined: lädt noch, null: noch keine.
   */
  const [personalCard, setPersonalCard] = useState<string | null | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      if (mode !== 'live' || !me.id) return;
      loadMyCards(me.id).then(
        (all) => all && setPersonalCard(all.find((c) => !c.groupId)?.id ?? null),
        () => {},
      );
    }, [mode, me.id]),
  );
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

  // Name wie in der Liste der Konten: der Deckname, unter dem das Konto auf dem Gerät gespeichert ist. Der Name ist
  // abgesetzt wie in „Deine {name} Gruppe“ (`nameFont`), damit er sich vom festen Satz unterscheidet.
  const signedInName = accounts.find((a) => a.userId === session?.user.id)?.name || profile.handle || me.name;
  const signedInLabel = t('Du bist als {name} angemeldet.');
  const nameAt = signedInLabel.indexOf('{name}');
  const signedInAs =
    session && !session.user.is_anonymous && signedInName && nameAt >= 0 ? (
      <Text style={styles.signedInAs} noTranslate>
        {signedInLabel.slice(0, nameAt)}
        <Text style={styles.signedInName} noTranslate>{signedInName}</Text>
        {signedInLabel.slice(nameAt + '{name}'.length)}
      </Text>
    ) : null;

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
      {/* Kopfbereich ohne Karte (Daria, 2026-11-17) */}
      <ProfileHeader
        user={me}
        name={profile.handle || me.name}
        details={[salutation(profile), profile.kiez ?? 'Kiez noch nicht festgelegt']}
        onPress={() => router.push('/account/profile')}
      />
      {/* Abschnitte wie auf „Funktionen“: ein Rahmen für alle Einstellungsseiten (SettingsSections, Daria, 2026-12-02) */}
      <SettingsSections>
      {/* Weitere Konten auf diesem Gerät: ein Tippen wechselt ohne Passwort (Daria, 2026-11-30). Darüber steht, als wer
          man angemeldet ist (Maria, 20.12.2026: „Du bist eingeloggt als / Konto wechseln“). Mit nur einem Konto bleibt der
          Satz allein, ohne Überschrift („Nur, wenn Du 2 Konten hast“). */}
      {otherAccounts.length ? (
        <FieldGroup heading label="Konto wechseln">
          {signedInAs}
          <NavList>
            {otherAccounts.map((a) => (
              <NavRow
                key={a.userId}
                label={a.name || t('Weiteres Konto')}
                // Was ein Tippen tut, steht links vom Pfeil (Maria, 20.12.2026: „bitte auch schreiben, was passiert, wenn ich
                // drauf drücke“). Der Name steht schon links, deshalb nur das Wort.
                value={switching === a.userId ? t('Wechselt …') : t('Wechseln')}
                muted={!!switching && switching !== a.userId}
                leading={
                  <Avatar
                    user={{ id: a.userId, name: a.name || '?', firstName: a.name || '?', avatar: a.avatarUrl ? { uri: a.avatarUrl } : undefined }}
                    diameter={ROW_ICON * 1.5}
                    badge={false}
                  />
                }
                onPress={() => switchTo(a.userId)}
              />
            ))}
          </NavList>
        </FieldGroup>
      ) : signedInAs}
      {/* Der Kater spricht oben wie in „Was Du so machst“, ein Tipp führt zu seinen Sprüchen (Daria, 2026-11-28).
          Mono behält die Zeile „Auf eine Frotzerei“ weiter unten. */}
      {!oneGroup && catSaying ? <Text style={styles.saying} onPress={() => router.push('/cat')}>{catSaying}</Text> : null}
      {/* Ansehen als ruhige Liste statt vier umrandeter Knöpfe (Daria, 2026-11-28). Das eigene Profil so, wie andere
          es sehen; das Schaufenster wie unter schaufenster/index. */}
      <FieldGroup heading label="So sehen Dich andere">
        <NavList>
          {/* Icons wie in den Gruppenzeilen (Daria, 2026-11-30). „Mein Profil“ trägt das eigene Profilbild: Das ist nach dem
              Icon-Regelwerk das Zeichen für „Dein Profil“, ein gezeichnetes Icon dafür gibt es nicht. */}
          <NavRow
            label="Mein Profil"
            leading={<Avatar user={{ ...me, name: profile.handle || me.name }} diameter={ROW_ICON * 1.5} />}
            onPress={() => router.push({ pathname: '/user/[id]', params: { id: me.id } })}
          />
          {/* Nur die eigene, persönliche Karte (Daria, 02.12.2026). Schaufenster stehen hier nicht mehr: Sie gehören zu einer
              Gruppe und stehen unter „Gemeinsam“; ihre Ansicht in der App und im Web öffnet man von dort. */}
          {showcase && !desktop ? (
            <NavRow
              label="Meine persönliche digitale Visitenkarte"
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
      <FieldGroup heading label="Gemeinsam">
        <NavGroup>
          {/* Kontakte zuerst (Daria, 2026-11-17) */}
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
          {modes.isVisible('groups') && !desktop ? (
            <NavGroupRow
              title="Meine Gruppen"
              description={groups.length === 0 ? 'Gründen oder beitreten' : groups.length === 1 ? '1 Gruppe' : t('{groups} Gruppen', { groups: groups.length })}
              leading={<Icon name="behausung" size={ROW_ICON} color={color.accountCards.ink} />}
              background={color.accountCards.friendship[1]}
              onPress={() => router.push('/groups')}
            />
          ) : null}
          {/* Die Verwaltung des Schaufensters steht auch am Desktop im Menü: „Schaufenster“ in der Seitenleiste zeigt das
              Schaufenster selbst (Daria, 01.12.2026) */}
          {showcase && oneGroup ? showcaseRow : null}
          {showcase && oneGroup ? cardsRow : null}
        </NavGroup>
        {/* „Schaufenster“, wenn Schaufenster für die Person freigeschaltet ist (Daria, 2026-11-10) */}
        {showcase && !oneGroup ? (
          <NavGroup>
            {showcaseRow}
            {cardsRow}
          </NavGroup>
        ) : null}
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
          {/* Tour mit Fragezeichen, Beispiele zum Ausprobieren (Daria, 31.10.2026) */}
          <NavGroupRow
            title="Wie geht KiezCoins"
            description="Beispiele zum Ausprobieren"
            leading={<Icon name="questionmark" size={ROW_ICON} color={color.accountCards.ink} />}
            background={color.accountCards.functional[1]}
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

/** Icons in den Zeilen der Kontoseite, 24 pt hoch */
const ROW_ICON = 16;

const styles = themed(() => StyleSheet.create({
  saying: { ...text.saying, color: color.text.primary },
  // Wer angemeldet ist: ruhiger Satz, der Name abgesetzt und in voller Farbe
  signedInAs: { ...text.body, color: color.text.secondary },
  signedInName: { fontFamily: nameFont(text.body.fontFamily), color: color.text.primary },
  // Derselbe Abstand wie im Inhalt von SubScreen, die Hülle für das Wischen nimmt ihn sonst weg
  slide: { gap: space[16] },
  // Kater der Bildmarke größer als sein gelbgrüner Kreis, der Kreis schneidet Ohren und Unterkante ab
  // Rund und beschnitten wie jedes Avatar (Daria, 2026-12-02: „sauberes Avatar im Kreis“)
  // Etwas Abstand nach oben, der Kater steht allein
  catGap: { marginTop: space[8] },
}));
