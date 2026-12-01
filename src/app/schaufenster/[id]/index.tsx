import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { Button } from '../../../components/Button';
import { Notice } from '../../../components/Content';
import { NavigationBar } from '../../../components/NavigationBar';
import { RichText } from '../../../components/RichText';
import { SubScreen } from '../../../components/Screen';
import { ManageButton, type ManageItem } from '../../../components/ShowcaseManage';
import { ShowcaseEventCard } from '../../../components/ShowcaseEventCard';
import { PlaceholderText, ServicesPoster, ShowcaseCover, ShowcaseLogo, StandardPosts } from '../../../components/ShowcasePlaceholder';
import { Text } from '../../../components/T';
import { Icon } from '../../../components/icons/Icon';
import { HandButton } from '../../../components/routine/cards';
import { styles as routine } from '../../../components/routine/styles';
import {
  acceptsFriends,
  BOOKING_PATTERN,
  follow,
  loadEntries,
  loadShowcase,
  publicSlugOf,
  requestAccess,
  requestShowcaseFriend,
  setShowcasePost,
  shortLink,
  showcasePublicLink,
  VISIBLE_ENTRIES,
  type Showcase,
  type ShowcaseAccess,
  type ShowcaseEntry,
  type ShowcaseFriendResult,
  type ShowcasePost,
} from '../../../data/showcase';
import { contactGroups, serviceItems, socialLink, telLink } from '../../../data/digitalCard.mjs';
import { countShowcaseVisit } from '../../../data/showcaseCard';
import { useAuth } from '../../../data/auth';
import { rememberInvite } from '../../../data/pendingInvite';
import { useStore } from '../../../data/store';
import { t } from '../../../data/texts';
import { useGoBack } from '../../../lib/goBack';
import { openInMaps, openLink, sharePlace } from '../../../lib/places';
import { shareLink } from '../../../lib/share';
import { themed, color, radius, shapes, size, space, text } from '../../../theme/tokens';
import { usePageGutter } from '../../../theme/layout';
import { useLook } from '../../../theme/look';

/**
 * Route `schaufenster/[id]` (Daria, 2026-11-10): Kopf mit Titelbild, Logo und Angaben, darunter die 10 neuesten Posts
 * und Termine. Das Team postet und legt Termine an, die Gründer:in bearbeitet. Bei „nur für Eingeladene“ sehen
 * andere nur den Kopf und können anfragen oder einen Code eingeben.
 */
export default function ShowcaseScreen() {
  useLook();
  const { id, folgen, anfreunden } = useLocalSearchParams<{ id: string; folgen?: string; anfreunden?: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const goBack = useGoBack();
  const gutter = usePageGutter();
  const { currentUserId, allGroups } = useStore();
  const [data, setData] = useState<{ showcase: Showcase; access: ShowcaseAccess } | null | undefined>(undefined);
  const [entries, setEntries] = useState<ShowcaseEntry[]>([]);
  const [busy, setBusy] = useState(false);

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

  // Anfreunden nach dem Scan (Daria, 2026-11-17: „mit der Person gleich nach dem Scannen anfreunden“): Der Knopf
  // erscheint, wenn die Gründer:in den Schalter in „Bearbeiten“ anlässt. Von der Webseite (?anfreunden=1) schickt die
  // App die Anfrage nach der Anmeldung einmal von selbst, wie beim Folgen.
  const [friendable, setFriendable] = useState(false);
  const [friendResult, setFriendResult] = useState<ShowcaseFriendResult | null>(null);
  const [friendError, setFriendError] = useState<string | null>(null);
  const befriended = useRef(false);
  useEffect(() => {
    if (!session || !id) return;
    acceptsFriends(id).then(setFriendable, () => setFriendable(false));
  }, [session, id]);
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
    setShowcasePost({ id: s.id, name: s.name });
    router.dismissTo({ pathname: '/feed', params: { reiter: 'kiez', erstellen: '1' } });
  };

  // Verwalten (Daria, 2026-11-11): Menü rechts in der Kopfzeile und ganz unten, „Post erstellen“ direkt vor dem Feed
  const manage: ManageItem[] = access.team
    ? [
        ...(s.switches.posten
          ? [
              { label: 'Post erstellen', onPress: post },
              { label: 'Termin erstellen', onPress: () => router.push({ pathname: '/schaufenster/[id]/termin', params: { id: s.id } }) },
            ]
          : []),
        ...(access.founder
          ? [
              // Inhalte und Einstellungen getrennt (2026-11-23): Einstellungen stehen auf der Seite „Schaufenster“
              { label: 'Inhalte bearbeiten', onPress: () => router.push({ pathname: '/schaufenster/[id]/bearbeiten', params: { id: s.id } }) },
              { label: 'Einstellungen', onPress: () => router.push('/schaufenster') },
            ]
          : []),
        // Digitale und Druckbare Visitenkarte getrennt, damit Weitergeben und Drucken nicht verwechselt werden (2026-11-23)
        { label: 'Digitale Visitenkarte teilen', onPress: () => router.push({ pathname: '/schaufenster/[id]/visitenkarte', params: { id: s.id, von: 'verwaltung' } }) },
        { label: 'Druckbare Visitenkarte (PDF)', onPress: () => router.push({ pathname: '/schaufenster/[id]/druck', params: { id: s.id } }) },
      ]
    : [];
  // Drei Punkte an den einzelnen Teilen (Daria, 01.12.2026): Bearbeitet wird dort, wo etwas steht. „Bearbeiten“ öffnet
  // „Inhalte bearbeiten“ am passenden Feld; Inhalte bearbeitet nur die Gründer:in, Termine das ganze Team.
  const editAt = (feld: 'kurztext' | 'services' | 'angaben') => [
    { label: 'Bearbeiten', onPress: () => router.push({ pathname: '/schaufenster/[id]/bearbeiten', params: { id: s.id, feld } }) },
  ];
  // Fürs Team „<Gruppenname> Schaufenster“ statt „Dein Schaufenster“: Es gehört zur Gruppe, nicht zur Person (Daria, 2026-11-12)
  const groupName = allGroups.find((g) => g.id === s.groupId)?.name;
  const title = access.team && groupName ? t('{group} Schaufenster', { group: groupName }) : 'Schaufenster';

  // Termine als eigene Reihe, Posts unten im grauen Feed (Daria, 2026-11-17)
  const events = entries.flatMap((e) => (e.kind === 'event' ? [e.event] : []));
  const posts = entries.flatMap((e) => (e.kind === 'post' ? [e.post] : []));
  const link = s.visibility === 'public' && s.switches.online ? showcasePublicLink(s.slug) : undefined;
  const cards = infoCards(s);
  // Ohne Posts stehen die Services als Plakat oben (Daria, 2026-11-28/29), sonst als eigener Abschnitt
  const servicesOnPoster = access.canSee && !posts.length && serviceItems(s.services).length > 0;

  return (
    <SubScreen
      title={title}
      navigation="back"
      onLeadingPress={goBack}
      header={
        <NavigationBar title={title} variant="back" onLeadingPress={goBack} trailing={manage.length ? <ManageButton items={manage} /> : undefined} />
      }
    >
      <View style={styles.page}>
        {/* Kopf wie auf der Webseite (Daria, 2026-11-17): Logo rechts im Ausschnitt des Titelbilds, Name in Unbounded,
            ohne eigenen Kasten. Die Farbe kommt aus den Karten darunter. */}
        <View style={styles.head}>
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
          {/* Kurztext mit drei Punkten rechts wie Services und „Gut zu wissen“ (Daria, 01.12.2026: „hier fehlt die
              Möglichkeit der Schnellbearbeitung“) */}
          {s.about || access.team ? (
            <View style={styles.aboutRow}>
              {s.about ? (
                // Markieren und kopieren (Daria, 2026-11-17)
                <Text noTranslate selectable style={[styles.about, styles.flex]}>
                  {s.about}
                </Text>
              ) : (
                <Text style={[styles.aboutEmpty, styles.flex]}>Noch keine Beschreibung</Text>
              )}
              {access.founder ? <ManageButton dots={color.text.primary} items={editAt('kurztext')} label="Mehr zum Kurztext" style={styles.aboutMore} /> : null}
            </View>
          ) : null}
          <View style={styles.pills}>
            {/* Wechsel zur Gruppe, nur fürs Team (Daria, 2026-11-17: „von Schaufenster zur Gruppe wechseln“) */}
            {access.team ? (
              <Pill
                filled
                label={groupName ? t('Zur Gruppe {group}', { group: groupName }) : t('Zur Gruppe')}
                onPress={() => router.dismissTo({ pathname: '/feed', params: { gruppe: s.groupId } })}
              />
            ) : access.canSee ? (
              // „<Name> folgen“, ein langer Name wird gekürzt (Daria, 2026-11-17)
              <Pill
                filled
                check={access.following}
                disabled={busy}
                label={access.following ? t('Du folgst') : t('{name} folgen')}
                name={access.following ? undefined : s.name}
                onPress={toggleFollow}
              />
            ) : null}
            {friendable && !access.founder && friendResult !== 'friends' ? (
              <Pill
                check={friendResult === 'sent'}
                disabled={busy || friendResult === 'sent'}
                label={friendResult === 'sent' ? t('Anfrage gesendet') : t('Mit {name} anfreunden')}
                name={friendResult === 'sent' ? undefined : s.name}
                onPress={befriend}
              />
            ) : null}
            {link ? <Pill label="Teilen" onPress={() => shareLink({ title: s.name, text: s.name, url: link })} /> : null}
            {/* Digitale Visitenkarte für alle außerhalb des Teams (2026-11-23): Kontakt speichern, Kontakt schicken */}
            {link && !access.team ? (
              <Pill label="Digitale Visitenkarte" onPress={() => router.push({ pathname: '/schaufenster/[id]/visitenkarte', params: { id: s.id, von: 'schaufenster' } })} />
            ) : null}
          </View>
        </View>

        {justFollowed ? <Notice message={t('Du folgst jetzt {name}.', { name: s.name })} /> : null}
        {friendResult === 'sent' ? <Notice message={t('Deine Freundschaftsanfrage an {name} ist unterwegs.', { name: s.name })} /> : null}
        {friendResult === 'friends' ? <Notice message={t('Du bist jetzt mit {name} befreundet.', { name: s.name })} /> : null}
        {friendError ? <Notice variant="warning" message={friendError} /> : null}

        {/* Schaufenster abgeschaltet (Feature `schaufenster`): Nur die Gruppe sieht es noch (Daria, 2026-11-10) */}
        {!s.switches.online ? (
          <Notice variant="warning" message="Dieses Schaufenster ist offline. Nur Eure Gruppe sieht es, im Feed und unter dem Link erscheint es nicht." />
        ) : null}

        {access.team || access.canSee ? null : (
          <View style={styles.buttons}>
            <Notice message="Dieses Schaufenster ist nur für eingeladene Personen. Du möchtest up to date bleiben? Frag einen Zugang für Dich an." />
            {access.request === 'requested' ? (
              <Text style={styles.meta}>Deine Anfrage ist unterwegs. Das Team meldet sich.</Text>
            ) : (
              <Button label="Zugang anfragen" variant="secondary" busy={busy} onPress={ask} />
            )}
            <Button label="Ich habe einen Code" variant="ghost" onPress={() => router.push('/schaufenster/beitreten')} />
          </View>
        )}

        {/* Services vor „Gut zu wissen“ (Daria, 2026-11-29). Ohne Posts als Plakat, sonst als Abschnitt. Ohne Services
            fehlt beides, auch fürs Team (Daria, 2026-11-18: „Leere Karten noch sichtbar“) */}
        {servicesOnPoster ? (
          <PosterMenu items={access.founder ? editAt('services') : []} label="Mehr zu den Services">
            <ServicesPoster services={s.services} />
          </PosterMenu>
        ) : s.services ? (
          <View style={routine.group}>
            <SectionHead title="Services" menu={access.founder ? editAt('services') : undefined} menuLabel="Mehr zu den Services" />
            <ServicesCard services={s.services} collapsed={s.servicesCollapsed} />
          </View>
        ) : null}

        {/* Angaben als ein weißes Plakat wie die Services (Daria, 2026-11-29: „Klasse!“). Vorher je Angabe eine Karte
            (2026-11-17 bis 2026-11-29) */}
        {cards.length ? (
          <PosterMenu items={access.founder ? editAt('angaben') : []} label="Mehr zu „Gut zu wissen“">
            <InfoPoster cards={cards} name={s.name} />
          </PosterMenu>
        ) : null}

        {access.canSee && events.length ? (
          <CardRow title="Termine" count={events.length}>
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
        ) : null}

        {/* Feed auf Grau wie die anderen Feeds (Daria, 2026-11-17), darunter Rechtliches und der Link */}
        <View style={[styles.band, { marginHorizontal: -gutter, paddingHorizontal: gutter }]}>
          {access.team && s.switches.posten ? <Button label="Post erstellen" icon="plus" onPress={post} /> : null}
          {access.canSee && posts.length ? (
            <View style={routine.group}>
              <SectionHead title="Neu im Schaufenster" />
              <View style={styles.list}>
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
              {/* Stehen die Services oben auf dem Plakat, bleibt hier nur „Willkommen“; die Öffnungszeiten stehen in „Gut zu wissen“ */}
              <StandardPosts name={s.name} kiez={s.kiez} services={servicesOnPoster ? undefined : s.services} openingHours={servicesOnPoster ? undefined : s.openingHours} />
            </View>
          ) : null}

          <View>
            {/* AGB eingeklappt, sie sind meist lang (Daria, 2026-11-11). Leer nur fürs Team (Daria, 2026-11-17) */}
            {s.terms ? (
              <FootRow label="AGB">
                <RichText value={s.terms} />
              </FootRow>
            ) : s.visibility === 'public' && access.team ? (
              <FootRow label="AGB">
                <PlaceholderText>AGB noch nicht hinterlegt</PlaceholderText>
              </FootRow>
            ) : null}
            {s.imprint || (s.visibility === 'public' && access.team) ? (
              <FootRow label="Impressum">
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
          {manage.length ? <ManageButton items={manage} style={styles.manageBottom} /> : null}
        </View>
      </View>
    </SubScreen>
  );
}

const LOGO = 80;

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
function infoCards(s: Showcase): InfoCardData[] {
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
 * kiezcoins.de/s/<kurzname>. Sonst (nur für Eingeladene, offline oder in der App) sagt die Seite, dass man sich
 * anmelden muss, statt „gibt es nicht mehr“.
 */
function GuestRedirect({ id }: { id: string }) {
  const router = useRouter();
  const goBack = useGoBack();
  const [slug, setSlug] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    publicSlugOf(id).then(setSlug, () => setSlug(null));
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
function SectionHead({ title, count, menu, menuLabel }: { title: string; count?: number; menu?: ManageItem[]; menuLabel?: string }) {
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
      {menu?.length ? <ManageButton dots={color.text.primary} items={menu} label={menuLabel} style={styles.headMore} /> : null}
    </View>
  );
}

/**
 * Drei Punkte oben rechts auf einem Plakat (Services, Gut zu wissen), auf der Zeile der kleinen Überschrift. Ohne
 * Einträge steht nur das Plakat.
 */
function PosterMenu({ items, label, children }: { items: ManageItem[]; label: string; children: ReactNode }) {
  if (!items.length) return <>{children}</>;
  return (
    <View>
      {children}
      <ManageButton dots={color.showcasePlaceholder.posterInk} items={items} label={label} style={styles.posterMore} />
    </View>
  );
}

/** Reihe mit Überschrift und Anzahl, seitlich wischbar, wie die Gruppen im Kalender (routine/cards) */
function CardRow({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(320, Math.max(240, Math.min(width, 480) - 96));
  const items = Children.toArray(children);
  // Reihen reichen bis an den Fensterrand und beginnen auf der Linie des Seitenrands
  const gutter = usePageGutter();
  const edge = { marginHorizontal: -gutter, paddingHorizontal: gutter };
  const edgeScroll = { marginHorizontal: -gutter };
  return (
    <View style={routine.group}>
      <SectionHead title={title} count={count} />
      {items.length === 1 ? (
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
function InfoPoster({ cards, name }: { cards: InfoCardData[]; name: string }) {
  return (
    <View style={styles.poster}>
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
            <View key={c.id} style={styles.posterRow}>
              <Text style={styles.posterLabel}>{POSTER_LABEL[c.id] ?? c.kicker}</Text>
              <View style={styles.posterCell}>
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
                {links.map((l) => {
                  const { label, sub } = linkParts(l);
                  // Mail und Telefon zeigen die Adresse, Netzwerke Dienst und @Name, Webseiten die kurze Adresse
                  const shown = /^(mailto|tel):/i.test(l) ? sub : sub ? `${label} ${sub}` : label;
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

/** Zeile einer Link-Karte: Mail, Netzwerk mit @Name oder die kurze Adresse der Webseite */
function linkParts(link: string): { label: string; sub: string } {
  if (/^mailto:/i.test(link)) return { label: t('E-Mail'), sub: link.slice(7) };
  if (/^tel:/i.test(link)) return { label: t('Telefon'), sub: link.slice(4) };
  const social = socialLink(link);
  // In der Karte „Webseiten“ genügt die Adresse; „Webseite“ über jeder Zeile wiederholte nur die Überschrift (2026-11-23)
  return social ? { label: social.network, sub: social.handle } : { label: shortLink(link), sub: '' };
}

/**
 * Runde Knöpfe im Kopf: gefüllt in der Signalfarbe oder mit Rand in der Signalfarbe. Mit `name` steht im Text `{name}`; nur der Name wird
 * gekürzt, der Rest des Satzes bleibt in jeder Sprache stehen.
 */
function Pill({
  label,
  name,
  onPress,
  filled,
  check,
  disabled,
}: {
  label: string;
  name?: string;
  onPress: () => void;
  filled?: boolean;
  check?: boolean;
  disabled?: boolean;
}) {
  // Abstand kommt aus `gap`, daher ohne Leerzeichen an den Rändern
  const [before, after = ''] = (name ? label.split('{name}') : [label]).map((p) => p.trim());
  const textStyle = [styles.pillText, filled && styles.pillTextFilled];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected: check }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, filled ? styles.pillFilled : styles.pillOutline, pressed && styles.pressed]}
    >
      {check ? <Icon name="check" size={16} color={filled ? (color.showcaseCards.onAction ?? color.showcaseCards.ink) : color.showcaseCards.ink} /> : null}
      {before ? <Text style={textStyle}>{before}</Text> : null}
      {name ? (
        <Text noTranslate numberOfLines={1} style={[textStyle, styles.pillName]}>
          {name}
        </Text>
      ) : null}
      {after ? <Text style={textStyle}>{after}</Text> : null}
    </Pressable>
  );
}

/** AGB und Impressum als schlichte Zeilen, ein Tipp klappt sie auf */
function FootRow({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.footRow}>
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
  manageBottom: { alignSelf: 'center' },
  cover: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md },
  // Logo rechtsbündig im Ausschnitt des Titelbilds wie im Web (Daria, 2026-11-17)
  logo: {
    position: 'absolute',
    right: space[12],
    bottom: -LOGO / 2,
    borderWidth: 6,
    borderColor: color.bg.screen,
  },
  // Rechts Platz fürs Logo, der Name läuft nie darunter
  nameBlock: { gap: space[2], paddingRight: LOGO + space[12] },
  name: { ...text.display, color: color.text.primary },
  kiez: { ...text.bodySm, color: color.text.secondary },
  // Etwas größere Schrift und mehr Luft (Daria, 2026-11-17)
  about: { ...text.bodyLarge, color: color.text.primary },
  aboutEmpty: { ...text.bodyLarge, color: color.text.secondary, fontStyle: 'italic' },
  aboutRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space[8] },
  flex: { flex: 1 },
  // Punkte mittig auf der ersten Zeile, Rand der Punkte bündig mit dem Seitenrand wie bei den Abschnitten
  aboutMore: { marginTop: -space[6], marginRight: -10 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8], marginTop: space[4] },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[6],
    // Höhe der Chips in der ganzen App (2026-11-30)
    minHeight: size.touchTarget,
    paddingHorizontal: space[16],
    borderRadius: radius.full,
  },
  pillFilled: { backgroundColor: color.showcaseCards.action ?? color.showcaseCards.event, maxWidth: '100%' },
  pillName: { flexShrink: 1 },
  // Zweitrangig: Rand und Schrift in der Signalfarbe (Daria, 2026-11-17)
  pillOutline: { borderWidth: 1.5, borderColor: color.showcaseCards.secondaryOnDark },
  pillText: { ...text.label, color: color.showcaseCards.secondaryOnDark },
  pillTextFilled: { color: color.showcaseCards.onAction ?? color.showcaseCards.ink },
  buttons: { gap: space[8] },
  // Höhe nach Inhalt wie die Karten in Routine (Daria, 2026-11-17)
  // Kartenreihen wie im Kalender: über die Seitenränder hinaus wischbar, Rand aus `usePageGutter()`
  row: { paddingVertical: space[6], gap: space[12], alignItems: 'flex-start' },
  slot: { flexDirection: 'column' },
  slotAlone: { alignSelf: 'stretch', maxWidth: 560 },
  // Plakat „Gut zu wissen“ (2026-11-29), Maße wie die Plakate in ShowcasePlaceholder
  // 34-px-Fläche der Punkte: Mitte auf der Kicker-Zeile (16 px) bei 24 px Innenabstand, Punkte bündig mit dem Rand
  posterMore: { position: 'absolute', top: space[24] - 9, right: space[24] - 10 },
  // In der Überschriftenzeile: ohne die Zeile höher zu machen, Punkte bündig mit dem Seitenrand
  headMore: { alignSelf: 'center', marginLeft: 'auto', marginVertical: -space[4], marginRight: -10 },
  poster: { padding: space[24], borderRadius: radius.post, gap: space[20], backgroundColor: color.showcasePlaceholder.posterPaper },
  posterKicker: { ...text.captionStrong, letterSpacing: 0.4, textTransform: 'uppercase', color: color.showcasePlaceholder.posterInk },
  posterRow: { flexDirection: 'row', gap: space[16], paddingVertical: space[12], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.showcasePlaceholder.posterRule },
  posterLabel: { ...text.caption, width: 72, paddingTop: 3, letterSpacing: 0.4, textTransform: 'uppercase', color: color.showcasePlaceholder.posterInk },
  posterCell: { flex: 1, minWidth: 0, gap: space[4] },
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
  // Deutlich Abstand zwischen den Karten (Daria, 2026-11-10)
  list: { gap: space[32] },
  meta: { ...text.caption, color: color.text.secondary },
  footRow: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.text.secondary },
  footHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56 },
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
