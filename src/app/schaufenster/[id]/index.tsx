import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';
import { Image } from 'expo-image';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { Notice, pairStyles } from '@kiezcoins/ui/components/Content';
import { NavigationBar } from '@kiezcoins/ui/components/NavigationBar';
import { PageTabBar } from '../../../components/TabBar';
import { RichText } from '../../../components/RichText';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { AddSlot } from '../../../components/AddSlot';
import { ShowcaseActions } from '../../../components/showcase/ShowcaseActions';
import { Pill } from '@kiezcoins/ui/components/Pill';
import { Fan } from '@kiezcoins/ui/components/Fan';
import * as Clipboard from 'expo-clipboard';
import { ActionSet, resolveActions, type ActionItem } from '@kiezcoins/ui/components/ActionMenu';
import { showcaseHead } from '@kiezcoins/ui/lib/actions';
import { ShowcaseEventCard } from '../../../components/ShowcaseEventCard';
import { PlaceholderText, ServicesPoster, ShowcaseCover, ShowcaseLogo, StandardPosts } from '../../../components/ShowcasePlaceholder';
import { Text } from '@kiezcoins/ui/components/T';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { HandButton } from '../../../components/routine/cards';
import { styles as routine } from '../../../components/routine/styles';
import {
  hasDigitalCard,
  BOOKING_PATTERN,
  follow,
  isShowcaseId,
  loadEntries,
  loadPublicShowcase,
  loadShowcase,
  publicSlugOf,
  requestAccess,
  requestShowcaseFriend,
  setShowcasePost,
  shortLink,
  showcasePublicLink,
  rememberOwnShowcase,
  VISIBLE_ENTRIES,
  type Showcase,
  type ShowcaseAccess,
  type ShowcaseEntry,
  type ShowcaseFriendResult,
  type ShowcasePost,
} from '../../../data/showcase';
import { contactGroups, serviceItems, socialLink, telLink } from '../../../data/digitalCard.mjs';
import { useReveal, Veiled } from '../../../components/Veiled';
import { useContactVeiled } from '../../../components/showcase/useContactVeiled';
import { countShowcaseVisit } from '../../../data/showcaseCard';
import { useAuth } from '../../../data/auth';
import { rememberInvite } from '../../../data/pendingInvite';
import { useStore } from '../../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { openInMaps, openLink, sharePlace } from '@kiezcoins/ui/lib/places';
import { shareLink } from '@kiezcoins/ui/lib/share';
import { themed, color, radius, shapes, space, text } from '@kiezcoins/ui/theme/tokens';
import { FEED_WALL_WIDTH, useDesktop, usePageGutter } from '@kiezcoins/ui/theme/layout';
import { useDesktopContentWidth } from '@kiezcoins/ui/components/desktopColumns';
import { useLook } from '@kiezcoins/ui/theme/look';
import { SeenBecause } from '../../../components/showcase/SeenBecause';
import { feedHref } from '../../../lib/feedLink';
import { useShowcaseRouteId, withShowcaseRoute } from '../../../components/showcase/ShowcaseRoute';

/**
 * Route `schaufenster/[id]` (Daria, 2026-11-10): Kopf mit Titelbild, Logo und Angaben, darunter die 10 neuesten Posts
 * und Termine. Das Team postet und legt Termine an, die Gründer:in bearbeitet. Bei „Auf Anfrage“ sehen
 * andere nur den Kopf (Name, Logo, Kurztext) und können anfragen oder einen Code eingeben (Daria, 2026-12-01).
 */
export default withShowcaseRoute(ShowcaseScreen);

function ShowcaseScreen() {
  useLook();
  const { folgen, anfreunden } = useLocalSearchParams<{ folgen?: string; anfreunden?: string }>();
  // Id auch unter `/schaufenster/<kurzname>` (components/showcase/ShowcaseRoute.tsx)
  const id = useShowcaseRouteId();
  const router = useRouter();
  const { session } = useAuth();
  const goBack = useGoBack();
  const gutter = usePageGutter();
  const { currentUserId, allGroups, groups } = useStore();
  const { desktop, wideNav } = useDesktop();
  // Ab 1200 px die Vorlage „Wand“ wie die Liste der Einträge (manage.tsx): Mitte 900 statt 620, damit Plakate und
  // Termine zu zweit Platz haben, statt dass ihr Innenabstand den Inhalt drückt (Daria, 01.12.2026: „Karte könnte
  // wachsen“; Rahmenregeln aus dem Desktop-Layout-Thread)
  useDesktopContentWidth(desktop && wideNav ? FEED_WALL_WIDTH : undefined);
  const [data, setData] = useState<{ showcase: Showcase; access: ShowcaseAccess } | null | undefined>(undefined);
  const [entries, setEntries] = useState<ShowcaseEntry[]>([]);
  const [busy, setBusy] = useState(false);
  // Mini-Fan „Teilen“ hinter dem Titel: zu als Ausgang (Daria, 02.12.2026), kurz „Link kopiert“ als Rückmeldung
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const reload = useCallback(() => {
    loadShowcase(id, currentUserId).then((d) => {
      setData(d);
      if (d?.access.canSee) loadEntries(id, currentUserId, d.showcase.switches.mehr).then(setEntries, () => setEntries([]));
    });
  }, [id, currentUserId]);
  useFocusEffect(reload);

  // Aufruf zählt für die Zusammenfassung des Teams (2026-11-23), einmal pro Öffnen; das Team selbst zählt nicht mit
  const counted = useRef(false);
  useEffect(() => {
    if (!data || counted.current || data.access.team) return;
    counted.current = true;
    countShowcaseVisit(data.showcase.slug, 'page');
  }, [data]);

  // Die Seitenleiste „Schaufenster“ führt zum zuletzt geöffneten eigenen Schaufenster, nicht immer zum ersten
  useEffect(() => {
    if (data?.access.team) rememberOwnShowcase(data.showcase.id);
  }, [data]);

  // Von der Webseite „<Name> in KiezCoins folgen“ (Daria, 2026-11-17): Ohne Anmeldung merkt sich die App das
  // Schaufenster fürs Onboarding und kommt danach hierher zurück. Angemeldet folgt sie einmal, ohne weiteren Tipp.
  const followed = useRef(false);
  const [justFollowed, setJustFollowed] = useState(false);
  useEffect(() => {
    if (!session && folgen === '1' && id) rememberInvite(id, 'showcase');
  }, [session, folgen, id]);
  useEffect(() => {
    if (folgen !== '1' || followed.current || !data) return;
    followed.current = true;
    router.setParams({ folgen: undefined });
    const { access } = data;
    if (access.team || !access.canSee || access.following) return;
    follow(data.showcase.id, true).then((ok) => {
      setJustFollowed(ok);
      reload();
    });
  }, [folgen, data, router, reload]);

  // Anfreunden nach dem Scan der Visitenkarte (Daria, 2026-11-17: „mit der Person gleich nach dem Scannen anfreunden“):
  // Von der Webseite (?anfreunden=1) schickt die App die Anfrage nach der Anmeldung einmal von selbst, wie beim Folgen.
  // Einen Knopf dafür hat das Schaufenster nicht mehr (Daria, 2026-12-01).
  const [friendResult, setFriendResult] = useState<ShowcaseFriendResult | null>(null);
  const [friendError, setFriendError] = useState<string | null>(null);
  const befriended = useRef(false);
  const befriend = useCallback(async () => {
    setFriendError(null);
    setBusy(true);
    try {
      setFriendResult(await requestShowcaseFriend(id));
    } catch (error) {
      setFriendError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }, [id]);
  useEffect(() => {
    if (!session && anfreunden === '1' && id) rememberInvite(id, 'showcase_friend');
  }, [session, anfreunden, id]);
  useEffect(() => {
    if (!session || anfreunden !== '1' || befriended.current || !data) return;
    befriended.current = true;
    router.setParams({ anfreunden: undefined });
    if (!data.access.founder) befriend();
  }, [session, anfreunden, data, router, befriend]);

  // Nur der Weg von der Webseite braucht die Anmeldung; die Beispieldaten (/demo) laufen ohne Sitzung
  if (!session && (folgen === '1' || anfreunden === '1')) return <Redirect href="/onboarding/welcome" />;

  if (data === undefined) {
    return (
      <SubScreen title="Schaufenster" navigation="back" onLeadingPress={goBack}>
        <ActivityIndicator color={color.text.secondary} />
      </SubScreen>
    );
  }
  // Ohne Anmeldung darf die App das Schaufenster nicht laden (2026-11-24): Gäste kommen zur öffentlichen Seite
  if (data === null && !session) return <GuestRedirect id={id} />;
  if (data === null) {
    return (
      <SubScreen title="Schaufenster" navigation="back" onLeadingPress={goBack}>
        <Notice message="Dieses Schaufenster gibt es nicht mehr, oder es ist gerade offline." />
      </SubScreen>
    );
  }

  const { showcase: s, access } = data;

  const toggleFollow = async () => {
    setBusy(true);
    await follow(s.id, !access.following);
    setBusy(false);
    reload();
  };
  const ask = async () => {
    setBusy(true);
    await requestAccess(s.id);
    setBusy(false);
    reload();
  };
  const post = () => {
    setShowcasePost({ id: s.id, name: s.name, groupId: s.groupId });
    router.dismissTo(feedHref({ reiter: 'kiez', erstellen: '1' }));
  };

  // „Zur Gruppe“ (Daria, 01.12.2026): nur, wenn es die Gruppe als Gruppe gibt. Ein Schaufenster, in dessen Gruppe man
  // allein ist, hat keine sichtbare Gruppe (isListedGroup); der Feed sprang dann in eine andere Gruppe oder einen leeren
  // Reiter. Steht im Menü „Verwalten“ statt als schwarzer Knopf im Kopf: Der Kopf zeigt, was alle sehen, und die Gruppe
  // ist nicht offen („Das wirkt so als wäre Gruppe für alle sichtbar“).
  const listedGroup = groups.find((g) => g.id === s.groupId);
  // Verwalten (Daria, 2026-11-11): Menü rechts in der Kopfzeile und ganz unten, „Post erstellen“ direkt vor dem Feed
  // Welche Einträge, sagt data/actions.ts (showcaseHead): „Zur Gruppe“, „Alle Inhalte bearbeiten“ (Stift) und
  // „Einstellungen“ fürs Team. „Alle“, weil die drei Punkte an den einzelnen Teilen schon je ein Feld bearbeiten. Posts
  // und Termine legt das gestrichelte Feld an der Stelle an, wo sie erscheinen (AddSlot). „Teilen“ steht direkt hinter
  // dem Titel, „Zur Digitalen Visitenkarte“ als Pille unter dem Namen (Daria, 02.12.2026)
  const link = s.visibility === 'public' && s.switches.online ? showcasePublicLink(s.slug) : undefined;
  const head = showcaseHead({ team: access.team, founder: access.founder, inListedGroup: !!listedGroup, hasLink: !!link, hasCard: hasDigitalCard(s) });
  const manage = resolveActions(
    head.manage,
    {
      toGroup: () => router.dismissTo(feedHref({ gruppe: s.groupId })),
      editAll: () => router.push({ pathname: '/schaufenster/[id]/bearbeiten', params: { id: s.id } }),
      // Inhalte und Einstellungen getrennt (2026-11-23): Einstellungen stehen auf der Seite „Schaufenster“
      settings: () => router.push('/schaufenster'),
    },
    { group: listedGroup?.name ?? '' },
  );
  const passAll = resolveActions(head.pass, {
    share: () => link && shareLink({ title: s.name, text: s.name, url: link }),
    digitalCard: () => router.push({ pathname: '/schaufenster/[id]/visitenkarte', params: { id: s.id, von: access.team ? 'verwaltung' : 'schaufenster' } }),
  });
  const share = passAll.find((a) => a.id === 'share');
  const pass = passAll.filter((a) => a.id !== 'share');
  // Drei Punkte an den einzelnen Teilen (Daria, 01.12.2026): Bearbeitet wird dort, wo etwas steht. „Bearbeiten“ öffnet
  // „Inhalte bearbeiten“ am passenden Feld; Inhalte bearbeitet nur die Gründer:in, Termine das ganze Team.
  // Posten (Daria, 01.12.2026: „Statt des primären Buttons könnten drei Punkte rechts oben das Menu öffnen“): Was nur das
  // Team darf, steht überall gleich hinter drei Punkten, nicht als schwarzer Knopf zwischen den Inhalten
  // Anlegen: gestricheltes Feld dort, wo das Neue erscheint (AddSlot). Nur wer posten darf, sieht es.
  const canAdd = access.team && s.switches.posten;
  const addEvent = () => router.push({ pathname: '/schaufenster/[id]/termin', params: { id: s.id } });
  const editAt = (feld: 'kurztext' | 'services' | 'angaben' | 'agb' | 'impressum') =>
    resolveActions(['edit'], { edit: () => router.push({ pathname: '/schaufenster/[id]/bearbeiten', params: { id: s.id, feld } }) });
  // Fürs Team „<Gruppenname> Schaufenster“ statt „Dein Schaufenster“: Es gehört zur Gruppe, nicht zur Person (Daria, 2026-11-12)
  const groupName = allGroups.find((g) => g.id === s.groupId)?.name;
  const title = access.team && groupName ? t('{group} Schaufenster', { group: groupName }) : 'Schaufenster';

  // Termine als eigene Reihe, Posts unten im grauen Feed (Daria, 2026-11-17)
  const events = entries.flatMap((e) => (e.kind === 'event' ? [e.event] : []));
  const posts = entries.flatMap((e) => (e.kind === 'post' ? [e.post] : []));
  const cards = infoCards(s);
  // Ohne Posts stehen die Services als Plakat oben (Daria, 2026-11-28/29), sonst als eigener Abschnitt
  const servicesOnPoster = access.canSee && !posts.length && serviceItems(s.services).length > 0;

  return (
    <SubScreen
      title={title}
      navigation="back"
      onLeadingPress={goBack}
      // Untere Leiste bleibt (Daria, 01.12.2026: „Schnellmenu nicht komplett ausblenden“)
      tabBar={<PageTabBar here={{ kind: 'showcase', id: s.id }} />}
      header={
        <NavigationBar
          title={title}
          variant="back"
          onLeadingPress={goBack}
          // „Teilen“ direkt hinter dem Titel (Daria, 02.12.2026: „Teilen Button bitte hier“)
          // Als Mini-Fan wie das Teilen der Visitenkarte und das Einladen (Daria, 02.12.2026: „Teilen hier inkonsistent,
          // also brauchen wir einen Mini-Fan für dieses Format“)
          afterTitle={
            share && link ? (
              <Fan
                size="mini"
                label={copied ? t('Link kopiert') : t(share.label)}
                open={shareOpen}
                onToggle={() => setShareOpen((o) => !o)}
                items={[
                  { key: 'share', label: t('Über andere Apps teilen'), onPress: () => (setShareOpen(false), share.onPress()) },
                  {
                    key: 'copy',
                    label: t('Link kopieren'),
                    onPress: () => {
                      setShareOpen(false);
                      Clipboard.setStringAsync(link).then(() => {
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1500);
                      });
                    },
                  },
                ]}
              />
            ) : undefined
          }
          trailing={manage.length ? <ActionSet ink={color.text.primary} items={manage} label="Schaufenster verwalten" editLabel="Alle Inhalte bearbeiten" style={styles.headActions} /> : undefined}
        />
      }
    >
      <View style={styles.page}>
        {/* Kopf wie auf der Webseite (Daria, 2026-11-17): Logo rechts im Ausschnitt des Titelbilds, Name in Unbounded,
            ohne eigenen Kasten. Die Farbe kommt aus den Karten darunter. */}
        <View style={styles.head}>
          {desktop ? (
            // Desktop wie die Webseite ab 1040 px (Daria, 2026-11-28, „Grid / Layout“ 01.12.2026): Titelbild fest 220 px
            // hoch statt 16:9 über die ganze Breite, Logo 112 px links halb im Bild, Name daneben auf seiner Unterkante,
            // Kiez darunter auf der Linie des Namens. Der Ring von 6 px liegt im Kreis, deshalb rechnen die Abstände ihn ab.
            <View>
              <ShowcaseCover image={s.cover} style={[styles.cover, styles.coverDesk]} />
              {/* Name und Kiez als ein Block neben dem Teil des Logos unter dem Bild, unten bündig mit dem Logo (Daria,
                  01.12.2026: „Layout, irgendwie nicht stimmig“; vorher hing der Kiez unter dem Logo) */}
              <View style={styles.whoDesk}>
                <ShowcaseLogo image={s.logo} size={LOGO_DESK + 2 * RING} style={styles.logoDesk} tone={{ circle: color.showcaseCards.event, mask: color.showcaseCards.ink }} />
                <View style={styles.nameDesk}>
                  <Text noTranslate style={styles.name}>
                    {s.name}
                  </Text>
                  {s.kiez ? (
                    <Text noTranslate style={styles.kiez}>
                      {s.kiez}
                    </Text>
                  ) : null}
                </View>
              </View>
            </View>
          ) : (
            <>
              <View>
                <ShowcaseCover image={s.cover} style={styles.cover} />
                <ShowcaseLogo image={s.logo} size={LOGO} style={styles.logo} tone={{ circle: color.showcaseCards.event, mask: color.showcaseCards.ink }} />
              </View>
              <View style={styles.nameBlock}>
                <Text noTranslate style={styles.name}>
                  {s.name}
                </Text>
                {s.kiez ? (
                  <Text noTranslate style={styles.kiez}>
                    {s.kiez}
                  </Text>
                ) : null}
              </View>
            </>
          )}
          {/* Eine Reihe unter dem Namen (Daria, 01.12.2026: „Still random Position“): Folgen, Teilen,
              Digitale Visitenkarte. Vorher stand Teilen allein unter dem Kurztext. */}
          <ShowcaseActions>
            {/* Weitergeben und Ansehen, für alle gleich gebaut; Verwalten steht nur oben rechts und unten auf der Seite
                (Daria, 01.12.2026: „Verwalten und Teilen sind zwei verschiedene Tätigkeiten“). „Zur Gruppe“ steht im
                Menü „Verwalten“ (siehe `manage`). */}
            {access.team ? null : access.canSee ? (
              // „<Name> folgen“, ein langer Name wird gekürzt (Daria, 2026-11-17)
              <Pill
                variant="signal"
                filled
                selected={access.following}
                disabled={busy}
                label={access.following ? t('Du folgst') : t('{name} folgen')}
                name={access.following ? undefined : s.name}
                onPress={toggleFollow}
              />
            ) : null}
            {/* Kein „Mit {Schaufenster} anfreunden“ mehr: Freundschaft gehört zur Person, über ihr Profil (Daria,
                2026-12-01). Nach dem Scan der Visitenkarte (?anfreunden=1) geht die Anfrage weiter an die Gründer:in. */}
            {/* Teilen und Digitale Visitenkarte (nur mit eingeschalteter Karte, Funktionen › „Digitale Visitenkarte“,
                Daria, 2026-12-01): Wörter und Reihenfolge aus data/actions.ts (showcaseHead), für alle gleich */}
            {/* Unter dem Namen nur noch der Weg zur Karte (Daria, 02.12.2026: „Zur Digitalen Visitenkarte ->“) */}
            {pass.map((a) => (
              <Pill key={a.id} variant="signal" label="Zur Digitalen Visitenkarte" icon="chevron-right" onPress={a.onPress} />
            ))}
          </ShowcaseActions>
          {/* Kurztext mit drei Punkten rechts wie Services und „Gut zu wissen“ (Daria, 01.12.2026: „hier fehlt die
              Möglichkeit der Schnellbearbeitung“) */}
          {/* Auf einer Fläche wie „Gut zu wissen“, damit der Text als ein Block zusammensteht (Daria, 01.12.2026: „Diesen
              Brocken ebenfalls auf eine Farbfläche gruppieren“). */}
          {s.about || access.team ? (
            <View style={[styles.aboutRow, styles.aboutPaper]}>
              {s.about ? (
                // Markieren und kopieren (Daria, 2026-11-17)
                <Text noTranslate selectable style={[styles.about, styles.flex]}>
                  {s.about}
                </Text>
              ) : (
                <Text style={[styles.aboutEmpty, styles.flex]}>Noch keine Beschreibung</Text>
              )}
              {access.founder ? <ActionSet ink={color.text.primary} items={editAt('kurztext')} label="Mehr zum Kurztext" editLabel="Kurztext bearbeiten" style={styles.aboutMore} /> : null}
            </View>
          ) : null}
        </View>

        {justFollowed ? <Notice message={t('Du folgst jetzt {name}.', { name: s.name })} /> : null}
        {friendResult === 'sent' ? <Notice message={t('Deine Freundschaftsanfrage an {name} ist unterwegs.', { name: s.name })} /> : null}
        {friendResult === 'friends' ? <Notice message={t('Du bist jetzt mit {name} befreundet.', { name: s.name })} /> : null}
        {friendError ? <Notice variant="warning" message={friendError} /> : null}

        {/* Schaufenster abgeschaltet (Feature `schaufenster`): Nur die Gruppe sieht es noch (Daria, 2026-11-10) */}
        {!s.switches.online ? (
          <Notice variant="warning" message="Dieses Schaufenster ist offline. Nur Eure Gruppe sieht es. Im Feed und unter dem Link erscheint es nicht." />
        ) : null}

        {access.team || access.canSee ? null : (
          <View style={styles.buttons}>
            {/* „Folgen auf Anfrage“ (Daria, 2026-12-01: „Diesem Schaufenster folgen, Anfragen“). Angenommen heißt folgen,
                Migration 20261201000600. Vorher hieß das „Zugang anfragen“ und die Person „Gast“. */}
            <Notice message="Diesem Schaufenster folgst Du auf Anfrage. Adresse, Angaben, Posts und Termine siehst Du, sobald das Team annimmt." />
            {access.request === 'requested' ? (
              <Text style={styles.meta}>Deine Anfrage ist unterwegs. Das Team meldet sich.</Text>
            ) : (
              <Button label="Anfragen" variant="secondary" busy={busy} onPress={ask} />
            )}
            <Button label="Ich habe einen Code" variant="ghost" onPress={() => router.push('/schaufenster/beitreten')} />
          </View>
        )}

        {/* Services vor „Gut zu wissen“ (Daria, 2026-11-29). Ohne Posts als Plakat, sonst als Abschnitt. Ohne Services
            fehlt beides, auch fürs Team (Daria, 2026-11-18: „Leere Karten noch sichtbar“) */}
        {/* Desktop: Services- und „Gut zu wissen“-Plakat nebeneinander, gleich hoch, 16 px Abstand wie die Kacheln der
            Webseite (Daria, 01.12.2026: „Grid / Layout“). Am Handy untereinander. */}
        {servicesOnPoster || s.services || cards.length ? (
        <View style={desktop && servicesOnPoster && cards.length ? styles.postersDesk : styles.postersStack}>
        {servicesOnPoster ? (
          <PosterMenu items={access.founder ? editAt('services') : []} label="Mehr zu den Services" editLabel="Services bearbeiten" style={desktop && cards.length ? styles.posterCol : undefined}>
            <ServicesPoster services={s.services} style={styles.posterFill} />
          </PosterMenu>
        ) : s.services ? (
          <View style={routine.group}>
            <SectionHead title="Services" menu={access.founder ? editAt('services') : undefined} menuLabel="Mehr zu den Services" editLabel="Services bearbeiten" />
            <ServicesCard services={s.services} collapsed={s.servicesCollapsed} />
          </View>
        ) : null}

        {/* Angaben als ein weißes Plakat wie die Services (Daria, 2026-11-29: „Klasse!“). Vorher je Angabe eine Karte
            (2026-11-17 bis 2026-11-29) */}
        {cards.length ? (
          <PosterMenu items={access.founder ? editAt('angaben') : []} label="Mehr zu „Gut zu wissen“" editLabel="„Gut zu wissen“ bearbeiten" style={desktop && servicesOnPoster ? styles.posterCol : undefined}>
            <InfoPoster cards={cards} name={s.name} showcaseId={s.id} />
          </PosterMenu>
        ) : null}
        </View>
        ) : null}
        {/* Warum hier ausgeblendete Angaben stehen (Daria, 03.12.2026), unter den Plakaten; nur Mitglieder kennen sie */}
        {cards.length > 0 && access.canSee ? (
          <SeenBecause showcase={s} role={access.founder ? 'founder' : access.team ? 'team' : 'member'} />
        ) : null}

        {access.canSee && events.length ? (
          <CardRow title="Termine" count={events.length} lead={canAdd ? <AddSlot label="Termin hinzufügen" onPress={addEvent} seed={2} /> : null}>
            {events.map((e) => (
              <ShowcaseEventCard
                key={e.id}
                event={e}
                team={access.team}
                onChanged={reload}
                onEdit={() => router.push({ pathname: '/schaufenster/[id]/termin', params: { id: s.id, termin: e.id } })}
                compact
              />
            ))}
          </CardRow>
        ) : canAdd ? (
          // Noch keine Termine: fürs Team der Platz, an dem sie erscheinen werden. Andere sehen nichts.
          <View style={routine.group}>
            <SectionHead title="Termine" />
            <AddSlot label="Termin hinzufügen" hint={t('Termine erscheinen hier unter dem Namen „{name}“.', { name: s.name })} onPress={addEvent} />
          </View>
        ) : null}

        {/* Feed auf Grau wie die anderen Feeds (Daria, 2026-11-17), darunter Rechtliches und der Link */}
        {/* Desktop: Die graue Fläche fluchtet mit den Blöcken darüber, statt über sie hinauszuragen (Daria, 01.12.2026:
            „Layout?“), der Inhalt rückt 24 px ein. Am Handy reicht sie bis an den Fensterrand. */}
        <View style={[styles.band, desktop ? styles.bandDesk : { marginHorizontal: -gutter, paddingHorizontal: gutter }]}>
          {access.canSee && posts.length ? (
            <View style={routine.group}>
              <SectionHead title="Neu im Schaufenster" />
              <View style={styles.list}>
                {canAdd ? <AddSlot label="Post hinzufügen" onPress={post} seed={1} /> : null}
                {posts.map((p) => (
                  <PostCard key={p.id} post={p} onPress={() => router.push({ pathname: '/challenge/[id]', params: { id: p.id } })} />
                ))}
              </View>
              {s.switches.mehr || entries.length < VISIBLE_ENTRIES ? null : (
                <Text style={styles.meta}>{t('Hier stehen die {n} neuesten Posts und Termine.', { n: VISIBLE_ENTRIES })}</Text>
              )}
            </View>
          ) : access.canSee ? (
            // Ohne Posts die Standard-Posts für alle, nicht nur fürs Team (Daria, 2026-11-28)
            <View style={routine.group}>
              <SectionHead title="Neu im Schaufenster" />
              {canAdd ? <AddSlot label="Post hinzufügen" hint="Bis zum ersten Post stehen hier für alle diese Plakate." onPress={post} seed={1} /> : null}
              {/* Stehen die Services oben auf dem Plakat, bleibt hier nur „Willkommen“; die Öffnungszeiten stehen in „Gut zu wissen“ */}
              <StandardPosts compact={desktop} name={s.name} kiez={s.kiez} services={servicesOnPoster ? undefined : s.services} openingHours={servicesOnPoster ? undefined : s.openingHours} />
            </View>
          ) : null}

          <View>
            {/* AGB eingeklappt, sie sind meist lang (Daria, 2026-11-11). Leer nur fürs Team (Daria, 2026-11-17) */}
            {s.terms ? (
              <FootRow label="AGB" menu={access.founder ? editAt('agb') : undefined}>
                <RichText value={s.terms} />
              </FootRow>
            ) : s.visibility === 'public' && access.team ? (
              <FootRow label="AGB" menu={access.founder ? editAt('agb') : undefined}>
                <PlaceholderText>AGB noch nicht hinterlegt</PlaceholderText>
              </FootRow>
            ) : null}
            {s.imprint || (s.visibility === 'public' && access.team) ? (
              <FootRow label="Impressum" menu={access.founder ? editAt('impressum') : undefined}>
                {s.imprint ? (
                  <Text noTranslate selectable style={styles.meta}>
                    {s.imprint}
                  </Text>
                ) : (
                  <PlaceholderText>Impressum noch nicht hinterlegt</PlaceholderText>
                )}
              </FootRow>
            ) : null}
            {/* Kein Link-Feld mehr unten, „Teilen“ im Kopf gibt den Link weiter (Daria, 2026-11-17: „Raus“) */}
          </View>
        </View>
        {/* Kein zweites „Verwalten“ unten (Daria, 01.12.2026: „lieber diesen Knopf unten ganz ausblenden, oben die drei
            Punkte müssen reichen“): Dasselbe Zeichen soll auf einer Seite nicht zwei verschiedene Menüs öffnen. Alles
            aus `manage` steht oben im Kopf, „Alle Inhalte bearbeiten“ als Stift, der Rest hinter den drei Punkten. */}
      </View>
    </SubScreen>
  );
}

const LOGO = 80;
/** Desktop: sichtbarer Kreis des Logos wie auf der Webseite, Ring in der Farbe der Seite, Einzug von links */
const LOGO_DESK = 112;
const RING = 6;
const INSET_DESK = space[24];

type InfoCardData = {
  id: string;
  kicker: string;
  title: string;
  body?: string;
  icon: 'map-pin' | 'clock-filled' | 'link' | 'calendar' | 'message' | 'friends';
  /** Kein Icon im Kopf, dafür das Icon in jeder Linkzeile statt des Pfeils (Webseiten, Daria, 2026-11-26) */
  iconInRows?: boolean;
  address?: string;
  /** Buchungslink, öffnet „Termin buchen“ (Cal.com o. ä., Daria, 2026-11-18) */
  booking?: string;
  /** Zahlungslink, öffnet „Bezahlen“ beim Anbieter (Stripe, SumUp, PayPal; Daria, 2026-11-23) */
  payment?: string;
  links?: string[];
  email?: string;
  /** Telefon als Zeile unter der Mail (Daria, 2026-11-24) */
  phone?: string;
};

/**
 * Karten für „Gut zu wissen“: Ort, Öffnungszeiten, Termin buchen, Bezahlen, Kontakt, Webseiten, Soziale Netzwerke. Leere Angaben fehlen ganz, auch fürs Team
 * (Daria, 2026-11-18: „Leere Karten noch sichtbar“). Ausfüllen geht über „Verwalten“. Nur Leerzeichen zählt als leer.
 */
function infoCards(full: Showcase): InfoCardData[] {
  // Angaben, die nicht für alle sichtbar sind, gibt die Datenbank nur Team und Follower:innen (Migration 20261201000800)
  const s = full;
  const cards: InfoCardData[] = [];
  const address = s.address?.trim();
  if (address) {
    const [first, ...rest] = address.split(',');
    // „In Karten öffnen“ und „Ort teilen“ nur mit Punkt; ohne Punkt ist der Ort als Text gespeichert (2026-11-23)
    cards.push({ id: 'ort', kicker: 'Ort', title: first.trim(), body: rest.join(',').trim() || undefined, icon: 'map-pin', address: s.coords ? address : undefined });
  }
  if (s.openingHours?.trim()) cards.push({ id: 'zeit', kicker: 'Öffnungszeiten', title: s.openingHours.trim(), icon: 'clock-filled' });
  // Termin buchen über Cal.com oder einen anderen Dienst (Daria, 2026-11-18); nur mit gültigem Link
  if (s.bookingUrl && BOOKING_PATTERN.test(s.bookingUrl)) {
    cards.push({ id: 'buchen', kicker: 'Termin buchen', title: '', body: t('Freie Zeiten sehen und online buchen.'), icon: 'calendar', booking: s.bookingUrl });
  }
  // Zahlungslinks (Daria, 2026-11-23): je Link eine Karte mit Titel, Betrag und „Bezahlen“; bezahlt wird beim Anbieter
  s.paymentLinks.forEach((p, i) =>
    cards.push({ id: `zahlung-${i}`, kicker: 'Bezahlen', title: p.title, body: p.amount, icon: 'link', payment: p.url }),
  );
  // Eigene Karten für Kontakt, Webseiten und soziale Netzwerke (Daria, 2026-11-23: „Can we do different cards“).
  // Bis dahin standen Mail und alle Links in einer Karte „Kontakt“ (2026-11-17).
  // Dieselben drei Gruppen wie die Digitale Visitenkarte und die Seite im Web (data/digitalCard.mjs)
  const { email, phone, websites: sites, social } = contactGroups(s);
  if (email || phone) cards.push({ id: 'kontakt', kicker: 'Kontakt', title: '', icon: 'message', email: email || undefined, phone: phone || undefined });
  if (sites.length) cards.push({ id: 'webseiten', kicker: sites.length === 1 ? 'Webseite' : 'Webseiten', title: '', icon: 'link', iconInRows: true, links: sites });
  if (social.length) cards.push({ id: 'netzwerke', kicker: 'Soziale Netzwerke', title: '', icon: 'friends', links: social });
  return cards;
}

/**
 * Gäste ohne Anmeldung (Daria, 2026-11-24): Ist das Schaufenster öffentlich, geht es im Browser zur öffentlichen Seite
 * kiezcoins.de/s/<kurzname>. Sonst (auf Anfrage, offline oder in der App) sagt die Seite, dass man sich
 * anmelden muss, statt „gibt es nicht mehr“.
 */
function GuestRedirect({ id }: { id: string }) {
  const router = useRouter();
  const goBack = useGoBack();
  const [slug, setSlug] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    // Unter `/schaufenster/<kurzname>` steht der Kurzname schon da; öffentlich ist er, wenn die öffentliche Seite lädt
    const found = isShowcaseId(id) ? publicSlugOf(id) : loadPublicShowcase(id).then((s) => s?.slug ?? null);
    found.then(setSlug, () => setSlug(null));
  }, [id]);
  useEffect(() => {
    if (slug && Platform.OS === 'web') window.location.replace(showcasePublicLink(slug));
  }, [slug]);
  if (slug === undefined || (slug && Platform.OS === 'web')) {
    return (
      <SubScreen title="Schaufenster" navigation="back" onLeadingPress={goBack}>
        <ActivityIndicator color={color.text.secondary} />
      </SubScreen>
    );
  }
  return (
    <SubScreen title="Schaufenster" navigation="back" onLeadingPress={goBack}>
      <Notice message="Dieses Schaufenster siehst Du, wenn Du bei KiezCoins angemeldet bist." />
      <Button label="Anmelden" onPress={() => router.push('/onboarding/welcome')} />
      {slug ? <Button label="Öffentliche Seite ansehen" variant="secondary" iconEnd="external" onPress={() => openLink(showcasePublicLink(slug))} /> : null}
    </SubScreen>
  );
}

/** Überschrift wie die Gruppen im Kalender, optional mit Anzahl oder drei Punkten fürs Team */
function SectionHead({ title, count, menu, menuLabel, editLabel }: { title: string; count?: number; menu?: ActionItem[]; menuLabel?: string; editLabel?: string }) {
  return (
    <View style={routine.groupHead}>
      <Text style={routine.groupTitle} accessibilityRole="header">
        {title}
      </Text>
      {count === undefined ? null : (
        <Text noTranslate style={routine.groupCount}>
          {count}
        </Text>
      )}
      {menu?.length ? <ActionSet ink={color.text.primary} items={menu} label={menuLabel ?? title} editLabel={editLabel ?? 'Bearbeiten'} style={styles.headMore} /> : null}
    </View>
  );
}

/**
 * Drei Punkte oben rechts auf einem Plakat (Services, Gut zu wissen), auf der Zeile der kleinen Überschrift. Ohne
 * Einträge steht nur das Plakat.
 */
function PosterMenu({ items, label, editLabel, children, style }: { items: ActionItem[]; label: string; editLabel: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  if (!items.length) return style ? <View style={style}>{children}</View> : <>{children}</>;
  return (
    <View style={style}>
      {children}
      <ActionSet ink={color.showcasePlaceholder.posterInk} items={items} label={label} editLabel={editLabel} style={styles.posterMore} />
    </View>
  );
}

/** Reihe mit Überschrift und Anzahl, seitlich wischbar, wie die Gruppen im Kalender (routine/cards) */
function CardRow({ title, count, lead, children }: { title: string; count: number; lead?: ReactNode; children: ReactNode }) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(320, Math.max(240, Math.min(width, 480) - 96));
  const items = Children.toArray(children);
  // Reihen reichen bis an den Fensterrand und beginnen auf der Linie des Seitenrands
  const gutter = usePageGutter();
  const edge = { marginHorizontal: -gutter, paddingHorizontal: gutter };
  const edgeScroll = { marginHorizontal: -gutter };
  const { desktop } = useDesktop();
  // Desktop: zwei Spalten statt Wischreihe, bündig mit den Plakaten darüber und 16 px Abstand wie sie. Die Reihe schnitt
  // dort die zweite Karte an der Spaltenkante ab (Daria, 01.12.2026: „wieso abschneiden?“). Gleich hoch je Zeile.
  const pairs = desktop ? items.reduce<ReactNode[][]>((rows, c, i) => (i % 2 ? rows[rows.length - 1].push(c) : rows.push([c]), rows), []) : [];
  return (
    <View style={routine.group}>
      <SectionHead title={title} count={count} />
      {/* Fürs Team das gestrichelte Feld „Termin hinzufügen“ unter der Überschrift, wie „Post hinzufügen“ über den Posts.
          Am Ende der Reihe läge es am Desktop außer Sicht. */}
      {lead}
      {desktop && items.length > 1 ? (
        <View style={styles.gridDesk}>
          {pairs.map((pair, r) => (
            <View key={r} style={styles.gridRow}>
              {pair.map((c, i) => (
                <View key={i} style={styles.gridCell}>
                  {c}
                </View>
              ))}
              {pair.length === 1 ? <View style={styles.gridCell} /> : null}
            </View>
          ))}
        </View>
      ) : items.length === 1 ? (
        // Eine einzelne Karte nimmt die ganze Breite ein, statt mit leerem Rand rechts zu stehen (Daria, 2026-11-18:
        // „wie die Karussell-Reihe aussieht, wenn nur noch eine Karte übrig ist“)
        <View style={[styles.row, edge]}>
          <View style={[styles.slot, styles.slotAlone]}>{items[0]}</View>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardWidth + space[12]}
          decelerationRate="fast"
          style={edgeScroll}
          contentContainerStyle={[styles.row, { paddingHorizontal: gutter }]}
        >
          {items.map((c, i) => (
            // Leicht schräg wie die Karten in Routine, abwechselnd
            <View key={i} style={[styles.slot, { width: cardWidth, transform: [{ rotate: shapes.tilted ? (i % 2 ? '0.7deg' : '-0.7deg') : '0deg' }] }]}>
              {c}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

/** Tippfläche der Textlinks im Plakat: mit 6 px Innenabstand oben und unten kommen sie auf gut 40 px, ohne sich zu überlappen */
const POSTER_HIT = { top: 4, bottom: 4, left: 4, right: 4 };

/** Kurze Namen links im Plakat, damit die Spalte schmal bleibt (Vorschlag 2026-11-29) */
const POSTER_LABEL: Record<string, string> = {
  ort: 'Ort',
  zeit: 'Geöffnet',
  buchen: 'Termin',
  kontakt: 'Kontakt',
  webseiten: 'Web',
  netzwerke: 'Sozial',
};

/**
 * „Gut zu wissen“ als ein weißes Plakat (Daria, 2026-11-29: „Klasse!“): gesetzt wie die Services auf dem gelbgrünen Plakat,
 * feine Linien, links klein die Art der Angabe, rechts der Inhalt. Services, Angaben und Willkommen wirken so wie eine
 * Serie. Links und Aktionen (In Karten öffnen, Ort teilen, Termin buchen, Bezahlen) stehen als unterstrichener Text in
 * der Zeile, keine Knöpfe auf dem Plakat. Feste Farben wie die Standard-Posts.
 */
function InfoPoster({ cards, name, showcaseId }: { cards: InfoCardData[]; name: string; showcaseId: string }) {
  // Adresse, Mail und Telefon verschwommen bis zum Antippen, wie auf der Digitalen Visitenkarte (Daria, 07.12.2026:
  // „Wieso … in der Karte aber im Schaufenster nicht?“). Antippen deckt auf und kopiert.
  // Das Schaufenster kann es ausschalten (Maria Arkadieff, 26.12.2026, Migration 20261227000100)
  const { reveal, isShown, heading } = useReveal(useContactVeiled(showcaseId));
  return (
    <View style={[styles.poster, styles.posterFill]}>
      <Text style={styles.posterKicker}>Gut zu wissen</Text>
      <View>
        {cards.map((c) => {
          const links = [...(c.email ? [`mailto:${c.email}`] : []), ...(c.phone ? [`tel:${c.phone}`] : []), ...(c.links ?? [])];
          const { address, booking, payment } = c;
          const actions: { label: string; onPress: () => void }[] = [
            ...(address ? [{ label: 'In Karten öffnen', onPress: () => openInMaps(address) }, { label: 'Ort teilen', onPress: () => sharePlace(address, name) }] : []),
            ...(booking ? [{ label: 'Termin buchen', onPress: () => openLink(booking) }] : []),
            ...(payment ? [{ label: 'Bezahlen', onPress: () => openLink(payment) }] : []),
          ];
          return (
            <View key={c.id} style={[pairStyles.row, styles.posterRow]}>
              <Text style={[pairStyles.label, styles.posterLabel]}>{heading(c.id, POSTER_LABEL[c.id] ?? c.kicker)}</Text>
              <View style={[pairStyles.value, styles.posterCell]}>
                {/* Ort: Straße und Rest verdeckt; ein Tipp auf eine der Zeilen deckt die ganze Adresse auf */}
                {c.id === 'ort' && c.title && !isShown(place(c)) ? (
                  <>
                    <Veiled value={c.title} label={t('Adresse')} style={styles.posterValue} onPress={() => reveal(c.id, place(c))} />
                    {c.body ? <Veiled value={c.body} label={t('Adresse')} style={styles.posterBody} onPress={() => reveal(c.id, place(c))} /> : null}
                  </>
                ) : (
                  <>
                    {c.title ? (
                      <Text noTranslate selectable style={styles.posterValue}>
                        {c.title}
                      </Text>
                    ) : null}
                    {c.body ? (
                      <Text noTranslate selectable style={c.title ? styles.posterBody : styles.posterValue}>
                        {c.body}
                      </Text>
                    ) : null}
                  </>
                )}
                {links.map((l) => {
                  const { label, sub } = linkParts(l);
                  // Mail und Telefon zeigen die Adresse, Netzwerke Dienst und @Name, Webseiten die kurze Adresse
                  const contact = /^(mailto|tel):/i.test(l);
                  const shown = contact ? sub : sub ? `${label} ${sub}` : label;
                  if (contact && !isShown(sub)) {
                    return <Veiled key={l} value={sub} label={label} style={styles.posterValue} onPress={() => reveal(c.id, sub)} />;
                  }
                  return (
                    <Pressable
                      key={l}
                      onPress={() => openLink(/^tel:/i.test(l) ? telLink(l.slice(4)) : l)}
                      accessibilityRole="link"
                      hitSlop={POSTER_HIT}
                      style={({ pressed }) => [styles.posterLinkRow, pressed && styles.pressed]}
                    >
                      <Text noTranslate style={[styles.posterValue, styles.posterLink]}>
                        {shown}
                      </Text>
                    </Pressable>
                  );
                })}
                {actions.length ? (
                  <View style={styles.posterActions}>
                    {/* Textlinks, aber mit ausreichend großer Tippfläche (POSTER_HIT) */}
                    {actions.map((x) => (
                      <Pressable key={x.label} onPress={x.onPress} accessibilityRole="button" hitSlop={POSTER_HIT} style={({ pressed }) => [styles.posterLinkRow, pressed && styles.pressed]}>
                        <Text style={styles.posterAction}>{x.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Ganze Adresse der Karte „Ort“, so wie sie gespeichert ist (zum Kopieren) */
const place = (c: InfoCardData) => [c.title, c.body].filter(Boolean).join(', ');

/** Zeile einer Link-Karte: Mail, Netzwerk mit @Name oder die kurze Adresse der Webseite */
function linkParts(link: string): { label: string; sub: string } {
  if (/^mailto:/i.test(link)) return { label: t('E-Mail'), sub: link.slice(7) };
  if (/^tel:/i.test(link)) return { label: t('Telefon'), sub: link.slice(4) };
  const social = socialLink(link);
  // In der Karte „Webseiten“ genügt die Adresse; „Webseite“ über jeder Zeile wiederholte nur die Überschrift (2026-11-23)
  return social ? { label: social.network, sub: social.handle } : { label: shortLink(link), sub: '' };
}

/** AGB und Impressum als schlichte Zeilen, ein Tipp klappt sie auf */
function FootRow({ label, children, menu }: { label: string; children: ReactNode; menu?: ActionItem[] }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.footRow}>
      <View style={styles.footLine}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={({ pressed }) => [styles.footHead, pressed && styles.pressed]}
      >
        <Text style={styles.footLabel}>{label}</Text>
        <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          <Icon name="chevron-right" size={18} color={color.text.primary} />
        </View>
      </Pressable>
      {/* Drei Punkte rechts wie an den anderen Teilen, für die Gründer:in (Daria, 01.12.2026) */}
      {menu?.length ? <ActionSet ink={color.text.primary} items={menu} label={t('Mehr zu {label}', { label: t(label) })} editLabel={t('{label} bearbeiten', { label: t(label) })} style={styles.footMore} /> : null}
      </View>
      {open ? <View style={styles.footBody}>{children}</View> : null}
    </View>
  );
}

/** Services auf einer eigenen Karte; eingeklappt, wenn die Gründer:in das so eingestellt hat */
function ServicesCard({ services, collapsed }: { services: string; collapsed: boolean }) {
  const [open, setOpen] = useState(!collapsed);
  return (
    <View style={styles.card}>
      {open ? (
        <RichText value={services} style={styles.cardInk} />
      ) : null}
      {services && collapsed ? (
        <View style={styles.cardActions}>
          <HandButton
            label={open ? 'Weniger anzeigen' : 'Services anzeigen'}
            tone={color.showcaseCards.secondaryOnCard}
            onPress={() => setOpen((o) => !o)}
          />
        </View>
      ) : null}
    </View>
  );
}

function PostCard({ post: p, onPress }: { post: ShowcasePost; onPress: () => void }) {
  const kind = p.type === 'before_after' ? t('Us-Challenge') : p.type === 'individual' ? t('We-Challenge') : t('Post');
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.post, pressed && styles.pressed]}>
      {p.image ? <Image source={p.image} style={styles.image} contentFit="cover" /> : null}
      <View style={styles.cardBody}>
        <Text style={styles.kicker}>{kind}</Text>
        {p.title ? (
          <Text noTranslate style={styles.title}>
            {p.title}
          </Text>
        ) : null}
        {p.body ? (
          <Text noTranslate style={styles.sub} numberOfLines={3}>
            {p.body}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = themed(() => StyleSheet.create({
  // Mehr Luft zwischen den Abschnitten (Daria, 2026-11-11)
  page: { gap: space[32] },
  // Kopf ohne Kasten wie auf der Webseite (Daria, 2026-11-17)
  head: { gap: space[16] },
  // Rechtsbündig: Verwalten steht rechts am Ding (Daria, 01.12.2026: „Kann das bitte rechtsbündig stehen“)
  cover: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md },
  // Logo rechtsbündig im Ausschnitt des Titelbilds wie im Web (Daria, 2026-11-17)
  logo: {
    position: 'absolute',
    right: space[12],
    bottom: -LOGO / 2,
    borderWidth: 6,
    borderColor: color.bg.screen,
  },
  // Abstand wie zwischen den Abschnitten der Seite (`page`), nebeneinander wie die Kacheln im Web
  postersStack: { gap: space[32] },
  postersDesk: { flexDirection: 'row', alignItems: 'stretch', gap: space[16] },
  posterCol: { flex: 1, minWidth: 0 },
  posterFill: { flexGrow: 1 },
  coverDesk: { aspectRatio: undefined, height: 220 },
  // Kreis 40 px im Bild (Oberkante des Rings 46), links 24 px eingerückt, Name 24 px neben dem Kreis
  whoDesk: { flexDirection: 'row', alignItems: 'flex-start', marginTop: -(40 + RING), paddingLeft: INSET_DESK - RING, gap: space[24] - RING },
  logoDesk: { borderWidth: RING, borderColor: color.bg.screen },
  // Unterkante des Namens auf der Unterkante des Kreises, nicht des Rings
  // Der Block beginnt 12 unter dem Bild; einzeilig endet der Kiez auf der Unterkante des Logos, ein langer Name
  // wächst nach unten statt ins Bild
  nameDesk: { flex: 1, minWidth: 0, gap: space[2], paddingTop: 40 + RING + space[12] },
  // Kiez auf der Linie des Namens, 8 px unter dem Kreis
  // Rechts Platz fürs Logo, der Name läuft nie darunter
  nameBlock: { gap: space[2], paddingRight: LOGO + space[12] },
  name: { ...text.display, color: color.text.primary },
  kiez: { ...text.bodySm, color: color.text.secondary },
  // Etwas größere Schrift und mehr Luft (Daria, 2026-11-17)
  about: { ...text.bodyLarge, color: color.text.primary },
  aboutEmpty: { ...text.bodyLarge, color: color.text.secondary, fontStyle: 'italic' },
  // Leise Fläche wie die graue Fläche unter den Posts, nicht so hell wie das Plakat (Daria, 01.12.2026: „Farbe
  // schwächer?“). Radius und Innenabstand wie die Plakate.
  aboutPaper: { padding: space[24], borderRadius: radius.post, backgroundColor: color.showcaseCards.band },
  aboutRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space[8] },
  flex: { flex: 1 },
  // Punkte mittig auf der ersten Zeile, Rand der Punkte bündig mit dem Seitenrand wie bei den Abschnitten
  aboutMore: { marginTop: -space[6], marginRight: -10 },
  buttons: { gap: space[8] },
  // Höhe nach Inhalt wie die Karten in Routine (Daria, 2026-11-17)
  // Kartenreihen wie im Kalender: über die Seitenränder hinaus wischbar, Rand aus `usePageGutter()`
  row: { paddingVertical: space[6], gap: space[12], alignItems: 'flex-start' },
  slot: { flexDirection: 'column' },
  slotAlone: { alignSelf: 'stretch', maxWidth: 560 },
  // Kopf: Die Kopfzeile lässt einen Textknopf 12 über die Kante ragen; die Punkte füllen ihr Feld fast ganz, also 4
  // zurück, damit ihr rechter Punkt auf der Kante steht (Daria, 01.12.2026: „nicht bündig“)
  headActions: { marginRight: space[4] },
  gridDesk: { gap: space[16], paddingTop: space[6] },
  gridRow: { flexDirection: 'row', alignItems: 'stretch', gap: space[16] },
  gridCell: { flex: 1, minWidth: 0 },
  // Plakat „Gut zu wissen“ (2026-11-29), Maße wie die Plakate in ShowcasePlaceholder
  // 34-px-Fläche der Punkte: Mitte auf der Kicker-Zeile (16 px) bei 24 px Innenabstand, Punkte bündig mit dem Rand
  posterMore: { position: 'absolute', top: space[24] - 9, right: space[24] - 10 },
  // In der Überschriftenzeile: ohne die Zeile höher zu machen, Punkte bündig mit dem Seitenrand
  headMore: { alignSelf: 'center', marginLeft: 'auto', marginVertical: -space[4], marginRight: -10 },
  poster: { padding: space[24], borderRadius: radius.post, gap: space[20], backgroundColor: color.showcasePlaceholder.posterPaper },
  posterKicker: { ...text.captionStrong, letterSpacing: 0.4, textTransform: 'uppercase', color: color.showcasePlaceholder.posterInk },
  posterRow: { paddingVertical: space[12], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.showcasePlaceholder.posterRule },
  posterLabel: { ...text.caption, width: 72, paddingTop: 3, letterSpacing: 0.4, textTransform: 'uppercase', color: color.showcasePlaceholder.posterInk },
  posterCell: { gap: space[4] },
  posterValue: { ...text.metricSm, color: color.showcasePlaceholder.posterInk },
  posterBody: { ...text.body, color: color.showcasePlaceholder.posterInk },
  posterLink: { textDecorationLine: 'underline' },
  posterLinkRow: { alignSelf: 'flex-start', paddingVertical: 6, marginVertical: -4 },
  posterActions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[16], rowGap: space[4], paddingTop: space[4] },
  posterAction: { ...text.label, color: color.showcasePlaceholder.posterInk, textDecorationLine: 'underline' },
  card: { gap: space[12], padding: space[20], borderRadius: radius.md, backgroundColor: color.showcaseCards.card },
  cardInk: { ...text.bodyLarge, color: color.showcaseCards.ink },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8], paddingTop: space[8] },
  // Feed auf Grau bis an den Rand, wie die anderen Feeds (Daria, 2026-11-17)
  band: {
    gap: space[24],
    // Bis an den Rand, Rand aus `usePageGutter()`
    marginBottom: -space[24],
    paddingTop: space[24],
    paddingBottom: space[48],
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    backgroundColor: color.showcaseCards.band,
  },
  bandDesk: { paddingHorizontal: space[24], borderBottomLeftRadius: 16, borderBottomRightRadius: 16, marginBottom: 0 },
  // Deutlich Abstand zwischen den Karten (Daria, 2026-11-10)
  list: { gap: space[32] },
  meta: { ...text.caption, color: color.text.secondary },
  footRow: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.text.secondary },
  footLine: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  footHead: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56 },
  footMore: { marginRight: -10 },
  footLabel: { ...text.bodyLarge, color: color.text.primary },
  footBody: { paddingBottom: space[16] },
  // Wenig Rundung wie die Posts im Feed (Daria, 2026-11-10)
  post: { borderRadius: radius.post, backgroundColor: color.showcaseCards.post, overflow: 'hidden' },
  pressed: { opacity: 0.7 },
  image: { width: '100%', aspectRatio: 4 / 3 },
  cardBody: { gap: space[4], padding: space[16] },
  kicker: { ...text.captionStrong, color: color.accent.signal },
  title: { ...text.cardTitle, color: color.text.primary },
  sub: { ...text.caption, color: color.text.secondary },
}));
