import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';

import { AvatarCropper } from '../../../components/AvatarCropper';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup, Notice, QuestionHint, SettingsSections } from '@kiezcoins/ui/components/Content';
import { CopyField, ghostUnderPill, PHONE_FIELD, SIDE_PILL_TOP, SwitchRow, TextField } from '@kiezcoins/ui/components/Form';
import { choosePhoto } from '../../../components/PhotoFields';
import { usePhotoCrop } from '../../../components/PhotoCropper';
import { PHONE_PATTERN } from '../../../data/digitalCard.mjs';
import { ColorWheel } from '../../../components/ColorWheel';
import { scrollIntoView } from '@kiezcoins/ui/components/Nudge';
import { PostersAlone } from '../../../components/showcase/PostersAlone';
import { ImageSlot } from '../../../components/showcase/ImageSlot';
import { InviteToGroup } from '../../../components/showcase/InviteToGroup';
import { NFC_STICKER, type SettingsArea } from '../../../components/showcase/ShowcaseSettingsRows';
import { RichTextField } from '../../../components/RichText';
import { LiveSave, SaveMark, useSaveMarks } from '@kiezcoins/ui/components/SaveMark';
import { errorText } from '../../../data/remote';
import { Segments } from '@kiezcoins/ui/components/Segments';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { SortableList } from '@kiezcoins/ui/components/SortableList';
import {
  hasDigitalCard,
  answerRequest,
  cardLinks,
  createCardShareToken,
  loadShowcase,
  loadFounderHidden,
  privateCardLinks,
  openRequests,
  setShowcasePoster,
  showcaseInviteLink,
  BG_PALETTE,
  readableOn,
  EMAIL_MAX,
  EMAIL_PATTERN,
  HEX,
  MAX_LINKS,
  notifySearchEngines,
  SEO_DESCRIPTION_MAX,
  SEO_TITLE_MAX,
  showcasePosters,
  loadShowcasePosters,
  setShowcasePosters,
  type ShowcasePosters,
  SLUG_MAX,
  slugStatus,
  updateShowcase,
  loadShowcaseFunctions,
  setShowcaseFunction,
  type CardOnlyField,
  type Showcase,
  type SlugStatus,
  type TeamCardPerson,
} from '../../../data/showcase';
import { loadMyCards, setPersonCardHidden } from '../../../data/teamCards';
import { CARD_ONLY_FIELDS, cardOnlyLinkList } from '../../../data/cardOnly.mjs';
import { askPublish, PrivacyOption, publishWarning, type PrivacySwitch } from '../../../components/PrivacyOption';
import { COUPLED_FIELD, COUPLED_FIELD_FOLLOWERS, SHOW_SWITCH, SHOW_SWITCH_PLAIN, LEVEL_WORD, newlyPublic, REACH, showcaseLevelText } from '../../../data/privacy';
import { NfcSticker } from '../../../components/showcase/NfcSticker';
import { lookupAddress, type AddressLookup, type Coords } from '@kiezcoins/daten/data/location';
import { useStore } from '../../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import type { ImageSource } from '../../../data/types';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { shareText } from '@kiezcoins/ui/lib/share';
import { themed, color, font, radius, space, text } from '@kiezcoins/ui/theme/tokens';
import { useDesktop } from '@kiezcoins/ui/theme/layout';
import { useSettingsWidth } from '@kiezcoins/ui/components/desktopColumns';
import { Pill } from '@kiezcoins/ui/components/Pill';
import { useAccentColor } from '@kiezcoins/ui/theme/signal';
import { useLook } from '@kiezcoins/ui/theme/look';
import { useShowcaseRouteId, withShowcaseRoute } from '../../../components/showcase/ShowcaseRoute';

/** Titel je Bereich; ohne Bereich die Inhalte */
const TITLES: Record<SettingsArea, string> = {
  sichtbarkeit: 'Menschen einladen',
  posten: 'Wer darf posten?',
  aussehen: 'Aussehen',
  adresse: 'Adresse und Suchmaschinen',
  nfc: 'NFC-Sticker Anleitung',
};

/**
 * Routen `schaufenster/[id]/bearbeiten` und `schaufenster/[id]/einstellungen?bereich=…`, nur die Gründer:in
 * (2026-11-23: Inhalte getrennt von Einstellungen). Ohne Bereich „Inhalte bearbeiten“: nur Texte und Bilder (Logo,
 * Titelbild, Name, Kurztext, Services, Kiez, Adresse, E-Mail, Telefon, Links, Öffnungszeiten, Impressum, AGB). Mit Bereich genau
 * eine Einstellung von der Seite „Schaufenster“: Einladung und Anfragen (ohne „Für alle sichtbar“), wer posten darf,
 * Aussehen, Adresse und Suchmaschinen. Schalter (Sichtbarkeit, Kalender-Abo, Google, Online-Buchung,
 * Freundschaftsanfragen) und Löschen stehen auf der Seite „Schaufenster“ selbst und speichern sofort (2026-11-23).
 * Speichern schickt die Angaben dieses Bildschirms; Sichtbarkeit und Buchungslink schickt es nicht mit, damit ein
 * älterer Stand die Schalter nicht zurückdreht.
 */
export default withShowcaseRoute(EditShowcase);

/** Live speichern: `choice` ist die Wahl aus der Kartensuche, `lookAgain` wiederholt die Kartensuche */
type PersistOptions = { choice?: { coords: Coords | null }; lookAgain?: boolean };

function EditShowcase() {
  useLook();
  useSettingsWidth();
  const { desktop } = useDesktop();
  // `feld`: aus dem Menü an einem Teil des Schaufensters, die Seite springt zu diesem Feld (Daria, 01.12.2026)
  const { bereich, feld } = useLocalSearchParams<{ bereich?: string; feld?: string }>();
  // Id auch unter `/schaufenster/<kurzname>` (components/showcase/ShowcaseRoute.tsx)
  const id = useShowcaseRouteId();
  const area = bereich && bereich in TITLES ? (bereich as SettingsArea) : undefined;
  const title = area ? TITLES[area] : 'Inhalte bearbeiten';
  const goBack = useGoBack();
  const { currentUserId, allGroups, users, load } = useStore();
  const [showcase, setShowcase] = useState<Showcase | null | undefined>(undefined);
  /**
   * Live speichern auf „Inhalte bearbeiten“ (Maria Arkadieff, 2026-12-21: „Änderungen sollten möglichst live gespeichert
   * werden“). Ein Textfeld speichert beim Verlassen, ein Schalter, ein Bild oder das Umsortieren der Links sofort; dann
   * steht am Feld „Gespeichert ✓“. Ein Schreibvorgang je Änderung, nie beim Tippen. `LiveSave` führt `persist` nach dem
   * Rendern aus, nacheinander. Wer die Seite verlässt, ehe ein Feld gespeichert hat, dem speichert sie den Rest ohne
   * Rückfrage; Adresse, Mail und Telefon, die dabei neu öffentlich würden, bleiben ausgeblendet (die sichere Wahl der
   * Rückfrage).
   */
  const saves = useSaveMarks();
  const [saveTick, setSaveTick] = useState(0);
  // Felder, die seit dem letzten Speichern verlassen oder umgeschaltet wurden, und eine Wahl aus der Kartensuche
  const pending = useRef<{ keys: Set<string>; how: PersistOptions }>({ keys: new Set(), how: {} });
  const requestSave = (key: string, how: PersistOptions = {}) => {
    pending.current.keys.add(key);
    pending.current.how = { ...pending.current.how, ...how };
    setSaveTick((n) => n + 1);
  };
  // Zuletzt gespeicherter Stand, sofort nach jedem Speichern (der Zustand `showcase` folgt erst beim nächsten Rendern)
  const savedRef = useRef<Showcase | null>(null);
  // Bilder und Schalter der Digitalen Visitenkarte, die schon geschickt sind: nicht bei jedem Speichern erneut
  const sentLogo = useRef<ImageSource | null | undefined>(undefined);
  const sentCover = useRef<ImageSource | undefined>(undefined);
  const appliedHidden = useRef<Record<string, string[]>>({});
  // Adresse, deren Kartensuche schon läuft oder die die Person weggeklickt hat: nicht noch einmal suchen
  const lookedUp = useRef('');
  const savedAny = useRef(false);
  const [founder, setFounder] = useState(false);
  const [form, setForm] = useState({ name: '', about: '', services: '', kiez: '', address: '', email: '', phone: '', openingHours: '', imprint: '', terms: '' });
  // Kartensuche zur geänderten Adresse (2026-11-23): Das Ergebnis steht unter dem Feld, bis die Person entscheidet.
  // Gefunden: bestätigen oder als Text speichern. Nicht gefunden oder Suche gestört: als Text speichern.
  const [addressCheck, setAddressCheck] = useState<(AddressLookup & { address: string }) | null>(null);
  const addressRef = useRef<View>(null);
  const servicesRef = useRef<View>(null);
  const imprintRef = useRef<View>(null);
  const termsRef = useRef<View>(null);
  const aboutRef = useRef<View>(null);
  // Mehrere Links (Daria, 2026-11-10); immer mindestens ein Feld
  const [links, setLinks] = useState<string[]>(['']);
  // Nicht für alle sichtbar (Daria, 2026-12-01): Adresse, Mail, Telefon, und je Link ein Schalter in derselben Reihenfolge
  const [cardOnly, setCardOnly] = useState<CardOnlyField[]>([]);
  // Mail und Telefon, die die Gründer:in auf ihrer eigenen Digitalen Visitenkarte ausgeblendet hat (Fund 5)
  const [founderHidden, setFounderHidden] = useState<CardOnlyField[]>([]);
  // Eigene Karten der Gründer:in: Ihr Schalter „Sichtbar für alle, die Deine Digitale Visitenkarte öffnen …“ steht bei
  // einer gekoppelten Angabe auch hier, wo er wirkt (Maria Arkadieff, 2026-12-09). `cardShown`: neue Stellung, noch
  // nicht gespeichert; true = auf der Digitalen Visitenkarte nicht mehr ausgeblendet.
  const [myCards, setMyCards] = useState<TeamCardPerson[]>([]);
  const [cardShown, setCardShown] = useState<Partial<Record<'email' | 'phone', boolean>>>({});
  const [linkCardOnly, setLinkCardOnly] = useState<boolean[]>([false]);
  // Fester Schlüssel je Link, damit beim Ziehen nichts an der falschen Zeile hängen bleibt (SortableList)
  const linkKeys = useRef<number[]>([]);
  const nextLinkKey = useRef(0);
  // Feld mit Fokus: Darunter öffnet sich der Schalter der PrivacyOption
  const [focusedField, setFocusedField] = useState<string | null>(null);
  // „Bei Google und anderen Suchmaschinen finden lassen“: Die Warnung nennt, wie es steht, und schaltet es auf Wunsch
  // gleich aus (Daria, 07.12.2026). undefined, solange nicht geladen; dann bleibt der Satz allgemein.
  const [searchListing, setSearchListing] = useState<boolean | undefined>(undefined);
  const showcaseId = showcase?.id;
  useEffect(() => {
    if (!showcaseId) return;
    loadShowcaseFunctions(showcaseId).then((fn) => setSearchListing(fn?.searchListing), () => {});
  }, [showcaseId]);
  const searchOff = () => {
    if (!showcaseId) return;
    setSearchListing(false);
    setShowcaseFunction(showcaseId, 'searchListing', false).then((ok) => {
      if (!ok) setSearchListing(true);
    });
  };
  const [servicesCollapsed, setServicesCollapsed] = useState(false);
  // Hintergrund der öffentlichen Seite (Daria, 2026-11-10); leer = Standard
  const [bgColor, setBgColor] = useState('');
  // Akzent des Themes (Daria, 2026-11-14)
  const accent = useAccentColor();
  // Eigene Adresse und Angaben für Suchmaschinen (Daria, 2026-11-11, Migration 20261111000200)
  const [slug, setSlug] = useState('');
  const [slugState, setSlugState] = useState<SlugStatus | undefined>();
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  // `null`: entfernt, wird beim Speichern gelöscht
  const [logo, setLogo] = useState<ImageSource | null | undefined>();
  // Logo wie das Profilbild (Daria, 01.12.2026): wählen, dann im Kreis verschieben und zoomen. Auch das jetzige Logo lässt
  // sich neu zuschneiden oder entfernen.
  const [logoCrop, setLogoCrop] = useState<string>();
  const uriOf = (photo?: ImageSource | null) =>
    typeof photo === 'object' && photo && 'uri' in photo && typeof photo.uri === 'string' ? photo.uri : undefined;
  const pickLogo = () =>
    choosePhoto((photo) => setLogoCrop(uriOf(photo)), {
      title: logo ? 'Logo ändern' : 'Logo hinzufügen',
      onRemove: logo ? () => {
        setLogo(null);
        if (!area) requestSave('bilder');
      } : undefined,
      extra: uriOf(logo) ? { text: 'Ausschnitt ändern', onPress: () => setLogoCrop(uriOf(logo)) } : undefined,
    });
  const [cover, setCover] = useState<ImageSource | undefined>();
  // Titelbild: Ausschnitt im Format des Kopfs auf dem Handy (16:9), über „Ausschnitt ändern“ im Menü (Daria, 01.12.2026)
  const coverCrop = usePhotoCrop((picked) => {
    setCover(picked);
    if (!area) requestSave('bilder');
  }, 16 / 9);
  const [posters, setPosters] = useState<Record<string, boolean>>({});
  const [postersLevel, setPostersLevel] = useState<ShowcasePosters | undefined>();
  const [requests, setRequests] = useState<{ userId: string; handle: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    loadShowcase(id, currentUserId).then((d) => {
      setShowcase(d?.showcase ?? null);
      setFounder(!!d?.access.founder);
      if (!d) return;
      const s = d.showcase;
      savedRef.current = s;
      sentLogo.current = s.logo;
      sentCover.current = s.cover;
      if (d.access.founder) {
        loadFounderHidden(s.id).then(setFounderHidden, () => {});
        loadMyCards(currentUserId).then((cards) => setMyCards(cards ?? []), () => {});
      }
      setForm({
        name: s.name,
        about: s.about ?? '',
        services: s.services ?? '',
        kiez: s.kiez ?? '',
        address: s.address ?? '',
        email: s.email ?? '',
        phone: s.phone ?? '',
        openingHours: s.openingHours ?? '',
        imprint: s.imprint ?? '',
        terms: s.terms ?? '',
      });
      setLinks(s.links.length ? s.links : ['']);
      setCardOnly(s.cardOnly);
      setLinkCardOnly(s.links.length ? s.links.map((l) => s.cardOnlyLinks.includes(l)) : [false]);
      setServicesCollapsed(s.servicesCollapsed);
      setBgColor(s.bgColor ?? '');
      setSlug(s.slug);
      setSeoTitle(s.seoTitle ?? '');
      setSeoDescription(s.seoDescription ?? '');
      setLogo(s.logo);
      setCover(s.cover);
      showcasePosters(s.groupId).then(setPosters);
      loadShowcasePosters(s.id).then(setPostersLevel);
    });
  }, [id, currentUserId]);

  // Zum Feld springen, sobald die Angaben stehen; ein Takt Pause, damit die Felder schon gemessen werden können
  const loaded = !!showcase;
  useEffect(() => {
    if (!loaded || area) return;
    const target = feld === 'kurztext' ? aboutRef : feld === 'services' ? servicesRef : feld === 'angaben' ? addressRef : feld === 'impressum' ? imprintRef : feld === 'agb' ? termsRef : null;
    if (!target) return;
    const timer = setTimeout(() => scrollIntoView(target.current), 50);
    return () => clearTimeout(timer);
  }, [loaded, feld, area]);

  // Beim Tippen prüfen, ob die Adresse frei ist (kurz warten, bis die Person aufhört zu tippen)
  useEffect(() => {
    if (!showcase?.seoReady || !slug || slug === showcase.slug) {
      setSlugState(undefined);
      return;
    }
    let current = true;
    const timer = setTimeout(() => {
      slugStatus(slug, showcase.id).then((state) => current && setSlugState(state));
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [slug, showcase]);

  const loadRequests = useCallback(() => {
    openRequests(id).then(setRequests, () => setRequests([]));
  }, [id]);
  useFocusEffect(loadRequests);


  if (showcase === undefined) {
    return (
      <SubScreen title={title} navigation="back" onLeadingPress={goBack}>
        <ActivityIndicator color={color.text.secondary} />
      </SubScreen>
    );
  }
  if (!showcase || !founder) {
    return (
      <SubScreen title={title} navigation="back" onLeadingPress={goBack}>
        <Notice message="Nur die Gründer:in der Gruppe kann das Schaufenster bearbeiten." />
      </SubScreen>
    );
  }

  const group = allGroups.find((g) => g.id === showcase.groupId);
  // „Inhalte bearbeiten“ und „Aussehen“ speichern live (Maria Arkadieff, 2026-12-21), die übrigen Bereiche haben eigene Wege
  const live = !area || area === 'aussehen';
  // Feld, das beim Verlassen speichert: „Gespeichert ✓“ an der Beschriftung
  const autosave = (key: string) => (live ? { onBlur: () => requestSave(key), saveState: saves.mark(key) } : {});
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const setAddress = (value: string) => {
    setAddressCheck(null);
    set('address')(value);
  };
  const linkOk = (l: string) => !l.trim() || /^https:\/\/\S+\.\S+$/i.test(l.trim());
  const linksOk = links.every(linkOk);
  const emailOk = !form.email.trim() || EMAIL_PATTERN.test(form.email.trim());
  const phoneOk = !form.phone.trim() || PHONE_PATTERN.test(form.phone.trim());
  const bgOk = !bgColor.trim() || HEX.test(bgColor.trim());
  const setLink = (i: number) => (value: string) => setLinks((all) => all.map((l, j) => (j === i ? value : l)));
  // Link von Stelle `from` nach `to` schieben (Griff mit drei Strichen, Daria, 2026-12-01). Die Wahl „Für alle
  // sichtbar, auch im Web“ und der Schlüssel der Zeile wandern mit.
  const moveLink = (from: number, to: number) => {
    if (from === to || to < 0 || to >= links.length) return;
    const move = <T,>(all: T[]) => {
      const next = [...all];
      next.splice(to, 0, next.splice(from, 1)[0]);
      return next;
    };
    linkKeys.current = move(links.map((_, k) => linkKeys.current[k] ?? nextLinkKey.current++));
    setLinks(move(links));
    setLinkCardOnly(move(links.map((_, k) => !!linkCardOnly[k])));
    if (live) requestSave(`link-${to}`);
  };
  // Link löschen (Maria, 21.12.2026: „Löschen und Kreuz als Outline Button … außerhalb des Inputs“). Wahl und Schlüssel
  // der Zeile gehen mit; der letzte Link wird nur geleert, damit das Feld zum Eintragen stehen bleibt.
  const removeLink = (i: number) => {
    if (links.length === 1) {
      setLinks(['']);
      setLinkCardOnly([false]);
      if (live) requestSave('link-0');
      return;
    }
    const drop = <T,>(all: T[]) => all.filter((_, k) => k !== i);
    linkKeys.current = drop(links.map((_, k) => linkKeys.current[k] ?? nextLinkKey.current++));
    setLinks(drop(links));
    setLinkCardOnly(drop(links.map((_, k) => !!linkCardOnly[k])));
    // „Gespeichert ✓“ am Link, der jetzt an dieser Stelle steht
    if (live) requestSave(`link-${Math.min(i, links.length - 2)}`);
  };
  const slugChanged = showcase.seoReady && slug !== showcase.slug;
  const slugOk = !slugChanged || slugState === 'frei' || slugState === 'eigen';
  const slugMessage =
    slugState === 'ungueltig'
      ? t('Die Adresse hat 3 bis 40 Zeichen: Kleinbuchstaben, Zahlen und Bindestriche.')
      : slugState === 'vergeben'
        ? t('Diese Adresse ist schon vergeben. Bitte wähle eine andere.')
        : slugState === 'reserviert'
          ? t('Diese Adresse ist reserviert. Bitte wähle eine andere.')
          : undefined;

  /**
   * Speichern. Punkt für Karte, Anfahrt und Kartenlinks (OpenStreetMap, 2026-11-18): Ohne Punkt steht der Ort überall
   * als reiner Text (2026-11-23). `choice` kommt aus der Kartensuche unter der Adresse: bestätigter Punkt oder null
   * für „als Text speichern“. Ohne `choice` sucht eine geänderte Adresse erst auf der Karte und speichert noch nicht.
   * Eine unveränderte Adresse behält ihren Punkt oder bleibt Text; eine leere löscht den Punkt.
   */
  const save = async (choice?: { coords: Coords | null }) => {
    // Angaben nicht geladen (showcase_details, 2026-12-01): Speichern würde Services, Links und Zeiten leeren
    if (!showcase.termsReady) {
      setFailed(t('Die Angaben konnten nicht geladen werden. Bitte öffne die Seite noch einmal.'));
      return;
    }
    // Rückfrage, bevor Adresse, Mail oder Telefon neu ins Web kommen (Daria, 03.12.2026). Nur bei „Demokratisch“ und
    // online steht etwas im Web; beim zweiten Aufruf nach der Kartensuche (`choice`) ist schon gefragt.
    let hiddenNow = cardOnly;
    if (!choice && showcase.visibility === 'public' && showcase.switches.online) {
      const before = { address: showcase.address, email: showcase.email, phone: showcase.phone };
      const state = (values: Record<CardOnlyField, string | undefined>, hidden: CardOnlyField[]) =>
        Object.fromEntries(CARD_ONLY_FIELDS.map((f) => [f, { value: values[f], hidden: hidden.includes(f) }]));
      const fields = newlyPublic(state(before, showcase.cardOnly), state(form, cardOnly));
      const answer = await askPublish(fields, 'web', showcase.slug, searchListing);
      if (answer === 'cancel') return;
      if (answer === 'hide') {
        hiddenNow = [...cardOnly.filter((f) => !fields.includes(f)), ...fields];
        setCardOnly(hiddenNow);
      }
    }
    setBusy(true);
    setFailed(null);
    try {
      const address = form.address.trim();
      let coords: Coords | null | undefined;
      if (choice) coords = choice.coords;
      else if (!address) coords = null;
      else if (address === (showcase.address ?? '').trim()) coords = undefined;
      else {
        const found = await lookupAddress(address);
        setAddressCheck({ ...found, address });
        setTimeout(() => scrollIntoView(addressRef.current), 50);
        return;
      }
      setAddressCheck(null);
      await updateShowcase(showcase.id, currentUserId, {
        ...form,
        coords,
        // AGB, Adresse, Titel und Beschreibung nur speichern, wenn sie geladen sind
        terms: showcase.termsReady ? form.terms : undefined,
        slug: slugChanged ? slug : undefined,
        seoTitle: showcase.seoReady ? seoTitle : undefined,
        seoDescription: showcase.seoReady ? seoDescription : undefined,
        links, servicesCollapsed, bgColor, logo, cover,
        // Sichtbarkeit je Angabe: nur speichern, wenn geladen (Migration 20261201000700 ausgeführt)
        cardOnly: showcase.cardReady ? hiddenNow : undefined,
        cardOnlyLinks: showcase.cardReady ? cardOnlyLinkList(links, linkCardOnly) : undefined });
      // Schalter der Digitalen Visitenkarte, hier umgelegt: auf jeder gekoppelten Karte die Angabe einblenden
      const shownNow = (['email', 'phone'] as const).filter((f) => cardShown[f] && coupledCards(f).length);
      for (const c of myCards.filter((card) => shownNow.some((f) => coupledCards(f).includes(card)))) {
        await setPersonCardHidden(c.id, (c.hidden ?? []).filter((h) => !shownNow.includes(h)), c.hiddenLinks ?? []);
      }
      // Die Gruppe heißt mit (Migration 20261201000200): Gruppenliste neu laden, damit dort der neue Name steht
      if (form.name.trim() !== showcase.name.trim()) load(currentUserId);
      if (showcase.visibility === 'public') notifySearchEngines(showcase.seoReady ? slug : showcase.slug);
      goBack();
    } catch (error) {
      setFailed((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  /**
   * Live speichern (s. `requestSave`): vergleicht mit dem zuletzt gespeicherten Stand und schickt nur, wenn sich etwas
   * geändert hat. Ungültige Eingaben bleiben liegen, der Fehler steht am Feld. Dieselben Regeln wie `save`: Rückfrage,
   * bevor Adresse, Mail oder Telefon neu ins Web kommen („Abbrechen“ setzt die Angabe zurück), und eine neue Adresse
   * erst nach der Kartensuche. Bis dahin bleibt die alte gespeichert, alles andere speichert schon.
   */
  const persist = async ({ leaving }: { leaving: boolean }) => {
    const keys = [...pending.current.keys];
    const { choice, lookAgain } = pending.current.how;
    pending.current = { keys: new Set(), how: {} };
    const base = savedRef.current ?? showcase;
    // Angaben nicht geladen (showcase_details, 2026-12-01): Speichern würde Services, Links und Zeiten leeren
    if (!base.termsReady) {
      if (!leaving) setFailed(t('Die Angaben konnten nicht geladen werden. Bitte öffne die Seite noch einmal.'));
      return;
    }
    const trimmed = (v?: string) => (v ?? '').trim();
    // Ungültige Angaben speichern nicht, der Fehler steht am Feld; für sie bleibt der gespeicherte Wert, der Rest geht
    const valid = {
      name: form.name.trim() ? form.name : base.name,
      email: emailOk ? form.email : (base.email ?? ''),
      phone: phoneOk ? form.phone : (base.phone ?? ''),
    };
    // Adresse: unverändert, leer, mit bestätigtem Punkt, beim Verlassen als Text; sonst erst auf der Karte suchen
    const address = trimmed(form.address);
    const addressNew = address !== trimmed(base.address);
    let coords: Coords | null | undefined;
    let next = { ...form, ...valid };
    if (choice) coords = choice.coords;
    else if (!addressNew) coords = undefined;
    else if (!address || leaving) coords = null;
    else {
      next = { ...next, address: base.address ?? '' };
      if (lookAgain || lookedUp.current !== address) {
        lookedUp.current = address;
        lookupAddress(address).then((found) => {
          setAddressCheck({ ...found, address });
          setTimeout(() => scrollIntoView(addressRef.current), 50);
        });
      }
    }
    // Rückfrage nur bei „Demokratisch“ und online, dort steht etwas im Web (Daria, 03.12.2026)
    let hiddenNow = cardOnly;
    if (base.visibility === 'public' && base.switches.online) {
      const state = (values: Record<CardOnlyField, string | undefined>, hidden: CardOnlyField[]) =>
        Object.fromEntries(CARD_ONLY_FIELDS.map((f) => [f, { value: values[f], hidden: hidden.includes(f) }]));
      const fields = newlyPublic(state({ address: base.address, email: base.email, phone: base.phone }, base.cardOnly), state(next, cardOnly));
      const answer = leaving ? 'hide' : await askPublish(fields, 'web', base.slug, searchListing);
      if (answer === 'hide') {
        hiddenNow = [...cardOnly.filter((f) => !fields.includes(f)), ...fields];
        setCardOnly(hiddenNow);
      }
      if (answer === 'cancel') {
        // Zurück auf den gespeicherten Stand der genannten Angaben, der Rest speichert
        const back = Object.fromEntries(fields.map((f) => [f, base[f] ?? '']));
        next = { ...next, ...back };
        hiddenNow = [...cardOnly.filter((f) => !fields.includes(f)), ...base.cardOnly.filter((f) => fields.includes(f))];
        setForm((f) => ({ ...f, ...back }));
        setCardOnly(hiddenNow);
        if (fields.includes('address')) {
          setAddressCheck(null);
          coords = undefined;
        }
      }
    }
    const cleanLinks = linksOk ? links.map((l) => l.trim()).filter(Boolean) : base.links;
    const linksHidden = linksOk ? cardOnlyLinkList(links, linkCardOnly) : base.cardOnlyLinks;
    // Schalter der Digitalen Visitenkarte, hier umgelegt: je gekoppelter Karte der Stand, den sie haben soll
    const cardHidden = myCards.map((c) => ({
      card: c,
      want: (c.hidden ?? []).filter((h) => !((h === 'email' || h === 'phone') && cardShown[h] && coupledCards(h).includes(c))),
    }));
    const cardsChanged = cardHidden.filter(({ card, want }) => want.join() !== (appliedHidden.current[card.id] ?? card.hidden ?? []).join());
    const fieldsChanged = (Object.keys(next) as (keyof typeof next)[]).some((k) => trimmed(next[k]) !== trimmed(base[k]));
    // Aussehen: eine ungültige eigene Farbe speichert nicht, der Fehler steht am Feld
    const nextBg = bgOk ? bgColor.trim() : (base.bgColor ?? '');
    const lookChanged = servicesCollapsed !== base.servicesCollapsed || nextBg !== (base.bgColor ?? '');
    const same = (a: string[], b: string[]) => [...a].sort().join('\n') === [...b].sort().join('\n');
    const showcaseChanged =
      fieldsChanged ||
      lookChanged ||
      cleanLinks.join('\n') !== base.links.join('\n') ||
      (base.cardReady && (!same(hiddenNow, base.cardOnly) || !same(linksHidden, base.cardOnlyLinks))) ||
      coords !== undefined ||
      logo !== sentLogo.current ||
      cover !== sentCover.current;
    if (!showcaseChanged && !cardsChanged.length) return;
    const sendLogo = logo !== sentLogo.current ? logo : undefined;
    const sendCover = cover !== sentCover.current ? cover : undefined;
    const work = (async () => {
      if (showcaseChanged) {
        await updateShowcase(base.id, currentUserId, {
          ...next,
          coords,
          terms: next.terms,
          seoTitle: base.seoReady ? seoTitle : undefined,
          seoDescription: base.seoReady ? seoDescription : undefined,
          links: cleanLinks, servicesCollapsed, bgColor: nextBg, logo: sendLogo, cover: sendCover,
          cardOnly: base.cardReady ? hiddenNow : undefined,
          cardOnlyLinks: base.cardReady ? linksHidden : undefined,
        });
      }
      for (const { card, want } of cardsChanged) {
        await setPersonCardHidden(card.id, want as ('email' | 'phone')[], card.hiddenLinks ?? []);
        appliedHidden.current[card.id] = want;
      }
    })();
    // „Gespeichert ✓“ an den Feldern, die den Vorgang ausgelöst haben; an der Adresse erst, wenn sie mitgeht
    const held = next.address !== form.address && !choice;
    keys.filter((k) => !(k === 'address' && held)).forEach((k) => saves.track(k, work));
    if (choice) setBusy(true);
    try {
      await work;
    } catch (error) {
      if (!leaving) Alert.alert(t('Nicht gespeichert'), errorText(error));
      return;
    } finally {
      if (choice) setBusy(false);
    }
    savedAny.current = true;
    if (sendLogo !== undefined) sentLogo.current = logo;
    if (sendCover !== undefined) sentCover.current = cover;
    if (choice || coords === null) setAddressCheck(null);
    const saved: Showcase = {
      ...base,
      ...Object.fromEntries(Object.keys(next).map((k) => [k, trimmed(next[k as keyof typeof next]) || undefined])),
      name: next.name.trim(),
      links: cleanLinks,
      cardOnly: base.cardReady ? hiddenNow : base.cardOnly,
      cardOnlyLinks: base.cardReady ? linksHidden : base.cardOnlyLinks,
      coords: coords === undefined ? base.coords : (coords ?? undefined),
      servicesCollapsed,
      bgColor: nextBg || undefined,
      logo: logo ?? undefined,
      cover,
    };
    savedRef.current = saved;
    if (!leaving) setShowcase(saved);
    // Die Gruppe heißt mit (Migration 20261201000200): Gruppenliste neu laden, damit dort der neue Name steht
    if (saved.name !== base.name.trim()) load(currentUserId);
    // Suchmaschinen einmal beim Verlassen benachrichtigen, nicht bei jedem Feld
    if (leaving && savedAny.current && saved.visibility === 'public') notifySearchEngines(saved.slug);
  };

  const changePostersLevel = async (next: ShowcasePosters) => {
    const before = postersLevel;
    setPostersLevel(next);
    if (!(await setShowcasePosters(showcase.id, next))) setPostersLevel(before);
  };

  const togglePoster = async (userId: string, allow: boolean) => {
    setPosters((p) => ({ ...p, [userId]: allow }));
    if (!(await setShowcasePoster(showcase.groupId, userId, allow))) setPosters((p) => ({ ...p, [userId]: !allow }));
  };

  const answer = async (userId: string, accept: boolean) => {
    await answerRequest(showcase.id, userId, accept);
    loadRequests();
  };

  const link = showcaseInviteLink(showcase.inviteCode);

  /**
   * Wer welche Angabe sieht, steht unter jedem Feld (Daria, 01.12.2026). Nach der Datenbank: Name, Bilder, Kurztext und
   * Kiez lesen alle Angemeldeten, solange das Schaufenster online ist (Policy „Schaufenster lesen“). Adresse, Kontakt,
   * Services, Links, Öffnungszeiten, Impressum und AGB geben `showcase_private` und `showcase_details` nur an die, die
   * das Schaufenster sehen dürfen (`can_see_showcase`: Team, bei „Für alle sichtbar“ alle, sonst Gäste; „Auf Anfrage“,
   * Daria, 2026-12-01). Ins Web kommt alles nur bei „Für alle
   * sichtbar“ und online (`public_showcase`). Offline sieht nur das Team etwas.
   */
  // Wörter aus data/privacy.ts (Daria, 03.12.2026: eine Quelle für alle Hinweise zur Sichtbarkeit)
  // Immer mit dem Namen der Gruppe (Daria, 07.12.2026); ohne geladenen Namen der des Schaufensters
  const named = (template: string) => t(template, { name: allGroups.find((g) => g.id === showcase.groupId)?.name ?? showcase.name });
  const reach = !showcase.switches.online
    ? { open: named(REACH.offline), contact: named(REACH.offline) }
    : showcase.visibility === 'public'
      ? { open: REACH.web, contact: REACH.web }
      : showcase.visibility === 'hidden'
        ? { open: named(REACH.hidden), contact: named(REACH.hidden) }
        : { open: REACH.inviteOpen, contact: named(showcase.switches.karte === false ? REACH.invite : REACH.inviteCard) };
  // Je Angabe ein Schalter (Daria, 2026-12-01, Migration 20261201000800; 07.12.2026 auf jeder Stufe): bei „Demokratisch“
  // „Für alle sichtbar, auch im Web“, sonst nach dem Kreis, der zuschaut (SHOW_SWITCH). Ausgeblendet sehen die Angabe
  // nur Mitglieder der Gruppe (Migration 20261207000700), mit Digitaler Visitenkarte auch, wer den Link zur Digitalen
  // Visitenkarte hat (K4); „Konspirativ“ hat keine (K5). Offline sieht nur die Gruppe etwas, dann bleibt der Hinweis
  // Text, ebenso ohne geladene Wahl (cardReady).
  const choice = showcase.cardReady && showcase.switches.online;
  const circleLabel = showcase.visibility === 'public' ? undefined : SHOW_SWITCH[showcase.visibility];
  const limitedReach =
    named(!showcase.switches.online ? REACH.offline : showcase.switches.karte === false || showcase.visibility === 'hidden' ? REACH.group : REACH.groupAndLink);
  // Ein Schalter je Angabe (PrivacyOption): bei „Demokratisch“ „Sichtbar für alle und von überall, auch im Web“ mit
  // Warnung für Adresse, Mail und Telefon, sonst nach dem Kreis, der zuschaut (an = ausgeblendet, nichts kommt ins Web).
  // Ohne Wahl (offline, nicht geladen) nur der Text.
  const hideSwitch = (hidden: boolean, setHidden: (hidden: boolean) => void, field?: CardOnlyField, plain = false): PrivacySwitch[] =>
    !choice
      ? []
      : circleLabel && showcase.visibility !== 'public'
        ? [{ label: plain ? SHOW_SWITCH_PLAIN[showcase.visibility] : circleLabel, value: !hidden, onChange: (on) => setHidden(!on) }]
        : [{ label: REACH.web, value: !hidden, onChange: (on) => setHidden(!on), warnAt: true, warning: publishWarning(field, 'web', showcase.slug, searchListing === undefined ? undefined : { on: searchListing, turnOff: searchOff }) }];
  const reachText = (values: boolean[]) => (values.length && !values[0] ? limitedReach : reach.contact);
  // Gekoppelt (Fund 5, Migration 20261209001000): Mail oder Telefon, die die Gründer:in auf ihrer eigenen Digitalen
  // Visitenkarte ausgeblendet hat, bleibt auch hier ausgeblendet. Bei „Etwas exklusiver“ gibt der Schalter sie
  // angenommenen Followern frei (Maria Arkadieff, 2026-12-09, Migration 20261209001100), bei „Konspirativ“ eingeladenen
  // Followern (Migration 20261209001200). Nur solange das Feld den gespeicherten Wert hat, denn die Kopplung prüft die
  // Datenbank am gespeicherten.
  const coupled = (field: CardOnlyField): field is 'email' | 'phone' =>
    (field === 'email' || field === 'phone') && founderHidden.includes(field) && form[field].trim() === (showcase[field] ?? '').trim();
  // Karten der Gründer:in, an denen die Kopplung hängt; dieselbe Prüfung wie showcase_founder_hides in der Datenbank
  const coupledCards = (field: 'email' | 'phone') => {
    const saved = (showcase[field] ?? '').trim();
    const same = (v?: string) => (field === 'email' ? (v ?? '').trim().toLowerCase() === saved.toLowerCase() : (v ?? '').trim() === saved);
    return myCards.filter(
      (c) =>
        (c.hidden ?? []).includes(field) &&
        ((!!showcase.cardKey && c.cardKey === showcase.cardKey) || (c.showcaseId === showcase.id && !!c.fromShowcase) || (!!saved && same(c[field]))),
    );
  };
  // Ein Absatz statt zwei Sätzen (Maria Arkadieff, 2026-12-09): ausgeblendet, bei „Etwas exklusiver“ und „Konspirativ“
  // außer für die Follower, solange ihr Schalter an ist. Darunter beide Schalter, die hier wirken: der des Schaufensters
  // und der Deiner Digitalen Visitenkarte. Ist dieser an, gilt wieder der übliche Text „Sichtbar für …“.
  const coupledHint = (field: 'email' | 'phone') => {
    // Ohne „auch“, solange davor der Absatz steht. Ist der Schalter der Digitalen Visitenkarte an, steht davor wieder die
    // Aufzählung „Sichtbar für …“, dann mit „auch“ (Regel in Texte.md, Maria Arkadieff, 2026-12-09)
    const own = hideSwitch(cardOnly.includes(field), (on) => { setCardOnly((all) => (on ? [...all.filter((f) => f !== field), field] : all.filter((f) => f !== field))); if (live) requestSave(field); }, field, !cardShown[field]);
    const card: PrivacySwitch[] = coupledCards(field).length
      ? [{ label: REACH.card, value: !!cardShown[field], onChange: (on) => { setCardShown((all) => ({ ...all, [field]: on })); if (live) requestSave(field); }, warnAt: true, warning: publishWarning(field, 'card') }]
      : [];
    const text = (values: boolean[]) => {
      const showcaseOn = own.length ? values[0] : undefined;
      if (card.length && values[own.length]) return reachText(own.length ? [values[0]] : []);
      const level = showcase.visibility;
      const followers = showcase.switches.online && (showcaseOn ?? !cardOnly.includes(field));
      return t(level !== 'public' && followers ? COUPLED_FIELD_FOLLOWERS[level][field] : COUPLED_FIELD[field], { name: showcase.name });
    };
    return { text, switches: [...own, ...card] };
  };
  const fieldHint = (field: CardOnlyField, note?: string) => ({
    helper: (
      <PrivacyOption
        {...(coupled(field)
          ? coupledHint(field)
          : {
              text: reachText,
              note,
              switches: hideSwitch(cardOnly.includes(field), (on) => { setCardOnly((all) => (on ? [...all.filter((f) => f !== field), field] : all.filter((f) => f !== field))); if (live) requestSave(field); }, field),
            })}
        reveal={focusedField === field}
      />
    ),
    onFocus: () => setFocusedField(field),
    ...autosave(field),
  });
  const linkHint = (i: number) => ({
    helper: (
      <PrivacyOption
        text={reachText}
        reveal={focusedField === `link-${i}`}
        switches={hideSwitch(!!linkCardOnly[i], (on) => { setLinkCardOnly((all) => links.map((_, k) => (k === i ? on : !!all[k]))); if (live) requestSave(`link-${i}`); })}
      />
    ),
    onFocus: () => setFocusedField(`link-${i}`),
    ...autosave(`link-${i}`),
  });

  return (
    <SubScreen
      title={title}
      navigation="back"
      onLeadingPress={goBack}
      actions={
        // „Wer darf posten?“ speichert jeden Schalter sofort, „Leute einladen“ und „NFC-Sticker“ haben nichts zu speichern
        // „Inhalte bearbeiten“ und „Aussehen“ speichern live (Maria Arkadieff, 2026-12-21), ohne Knopf
        live || area === 'posten' || area === 'sichtbarkeit' || area === 'nfc' ? undefined : (
          <Button label="Speichern" busy={busy} disabled={!form.name.trim() || !linksOk || !emailOk || !phoneOk || !bgOk || !slugOk} onPress={() => save()} />
        )
      }
    >
      {/* Abschnitte wie auf allen Einstellungsseiten (SettingsSections, Daria, 2026-12-02) */}
      <SettingsSections>
      {area ? null : (
      <>
      <LiveSave tick={saveTick} persist={persist} />
      <AvatarCropper
        uri={logoCrop}
        onCancel={() => setLogoCrop(undefined)}
        onDone={(uri) => {
          setLogoCrop(undefined);
          setLogo({ uri });
          if (live) requestSave('bilder');
        }}
      />
      <FieldGroup heading label="Bilder">
        <View style={styles.pictures}>
          <ImageSlot label="Logo" round image={logo ?? undefined} onPress={pickLogo} onDrop={(p) => setLogoCrop(uriOf(p))} />
          <ImageSlot label="Titelbild" image={cover} onPress={() => choosePhoto(coverCrop.picked, { title: 'Titelbild', extra: coverCrop.cropOption(cover) })} onDrop={coverCrop.picked} />
          {coverCrop.cropper}
          {saves.mark('bilder') ? (
            <View style={styles.picturesMark} pointerEvents="none">
              <SaveMark state={saves.mark('bilder')} />
            </View>
          ) : null}
        </View>
        <Text style={styles.meta}>{reach.open}</Text>
      </FieldGroup>

      <FieldGroup heading label="Angaben">
        <TextField label="Name" required value={form.name} onChangeText={set('name')} maxLength={60} helperText={reach.open} error={live && !form.name.trim() ? t('Bleibt das Feld leer, bleibt der bisherige Name gespeichert.') : undefined} {...autosave('name')} />
        <View ref={aboutRef} collapsable={false}>
          <TextField label="Kurztext" multiline value={form.about} onChangeText={set('about')} maxLength={1000} placeholder="Wer seid Ihr, was gibt es bei Euch?" helperText={reach.open} {...autosave('about')} />
        </View>
        {/* Services als formatierbarer Text (Daria, 2026-11-10) */}
        <View ref={servicesRef} collapsable={false}>
          <RichTextField label="Services" value={form.services} onChange={set('services')} maxLength={4000} helperText={reach.contact} {...autosave('services')} />
        </View>
        <TextField label="Kiez" value={form.kiez} onChangeText={set('kiez')} maxLength={80} placeholder="Connewitz" helperText={reach.open} {...autosave('kiez')} />
        <View ref={addressRef} collapsable={false} style={styles.addressBlock}>
          <TextField
            label="Adresse"
            value={form.address}
            onChangeText={setAddress}
            maxLength={160}
            {...fieldHint(
              'address',
              !addressCheck && form.address.trim() && form.address.trim() === (showcase.address ?? '').trim() && !showcase.coords
                ? t('Ohne Ort auf der Landkarte gespeichert: Deine Seite zeigt die Adresse als Text, ohne Kartenausschnitt, Kartenlink und Anfahrt.')
                : undefined,
            )}
          />
          {addressCheck ? (
            <AddressCheck
              check={addressCheck}
              busy={busy}
              onSave={(coords) => (live ? requestSave('address', { choice: { coords } }) : save({ coords }))}
              onRetry={() => (live ? requestSave('address', { lookAgain: true }) : save())}
              onClose={() => setAddressCheck(null)}
            />
          ) : null}
        </View>
        {/* Kontakt-Mail (Daria, 2026-11-17): auf der Seite und der Visitenkarte zum Antippen */}
        <TextField
          label="E-Mail"
          value={form.email}
          onChangeText={set('email')}
          maxLength={EMAIL_MAX}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          placeholder="hallo@kiezblick.de"
          {...fieldHint('email')}
          error={emailOk ? undefined : 'Bitte eine E-Mail-Adresse wie hallo@kiezblick.de eintragen'}
        />
        {/* Telefon (Daria, 2026-11-24): steht mit der Mail in der Karte „Kontakt“, zum Antippen */}
        <TextField
          label="Telefon"
          value={form.phone}
          onChangeText={set('phone')}
          maxLength={30}
          {...fieldHint('phone')}
          placeholder="0341 123456"
          {...PHONE_FIELD}
          error={phoneOk ? undefined : 'Bitte nur Ziffern, Leerzeichen und + ( ) / - eintragen'}
        />
        {/* Reihenfolge der Links (Daria, 2026-11-23): Sie gilt auf der Seite, der Visitenkarte und für die Auswahl der
            druckbaren Karte, die die ersten Links vorauswählt */}
        {/* Links und „Weiteren Link hinzufügen“ als eine Gruppe (Daria, 01.12.2026: „Knopf gehört zur Liste der Links davor,
            ist aber optisch näher am Feld danach“). Der Knopf hat 52 px Höhe mit Luft in sich: oben rückt er an die Links,
            unten hält er Abstand zum nächsten Feld. */}
        {/* Umsortieren mit dem Griff wie in der Druckbaren Visitenkarte und bei den Gruppen (Daria, 2026-12-01: „Wieso
            nicht die drei Linien, die wir auch sonst verwenden?“), statt der Textlinks „Nach oben“ und „Nach unten“. Die
            beiden Wege gibt es weiter für Screenreader und Pfeiltasten am Griff (SortableList). */}
        <View style={styles.linkList}>
        <SortableList
          count={links.length}
          itemKey={(i) => `link-${(linkKeys.current[i] ??= nextLinkKey.current++)}`}
          onMove={moveLink}
          handleLabel={(i) => t('Link {n} verschieben', { n: i + 1 })}
          renderItem={(i, handle) => {
            const l = links[i];
            return (
          <View style={styles.linkItem}>
            <View style={styles.linkField}>
            <TextField
              label={links.length > 1 ? t('Link {n}', { n: i + 1 }) : t('Link')}
              value={l}
              onChangeText={setLink(i)}
              maxLength={300}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              placeholder={i === 0 ? 'https://kiezblick.de' : 'https://instagram.com/kiezblick'}
              {...linkHint(i)}
              error={linkOk(l) ? undefined : 'Der Link beginnt mit https://'}
              // Griff im Feld, Löschen daneben (Maria, 21.12.2026)
              end={handle}
            />
            </View>
            {links.length > 1 || l.trim() ? (
              <View style={styles.linkRemove}>
                <Pill
                  label="Löschen"
                  icon="close"
                  accessibilityLabel={t('Link {n} löschen', { n: i + 1 })}
                  onPress={() => removeLink(i)}
                />
              </View>
            ) : null}
          </View>
            );
          }}
        />
        {links.length < MAX_LINKS ? (
          <Button label="Weiteren Link hinzufügen" icon="plus" variant="ghost" style={[styles.addLink, desktop ? styles.addLinkDesk : null]} onPress={() => {
            linkKeys.current = [...links.map((_, k) => linkKeys.current[k] ?? nextLinkKey.current++), nextLinkKey.current++];
            setLinkCardOnly((all) => [...links.map((_, k) => !!all[k]), false]);
            setLinks((all) => [...all, '']);
          }} />
        ) : null}
        </View>
        {/* Hinweis zur Schreibweise (Daria, 2026-11-18: Google Business Profile): so übernimmt Google die Zeiten von der
            öffentlichen Seite (api/_oeffnungszeiten.mjs) */}
        <TextField
          label="Öffnungszeiten"
          multiline
          {...autosave('openingHours')}
          value={form.openingHours}
          onChangeText={set('openingHours')}
          maxLength={400}
          placeholder="Mo–Fr 9–18 Uhr"
          // Sichtbarkeit als letzter Abschnitt auf eigener Zeile (Daria, 07.12.2026). Suchmaschinen lesen die Zeiten nur
          // bei „Demokratisch“, nur dort steht der Satz dazu.
          helper={
            <PrivacyOption
              text={reach.contact}
              note={
                showcase.visibility === 'public'
                  ? t('Je Zeile Tage und Uhrzeit, zum Beispiel „Sa 10–14 Uhr“. So übernehmen Google und andere Suchmaschinen die Zeiten.')
                  : t('Je Zeile Tage und Uhrzeit, zum Beispiel „Sa 10–14 Uhr“.')
              }
            />
          }
        />
        <View ref={imprintRef} collapsable={false}>
          <TextField label="Impressum" multiline value={form.imprint} onChangeText={set('imprint')} maxLength={1000} helperText={reach.contact} {...autosave('imprint')} />
        </View>
        <QuestionHint
          question="Brauche ich ein Impressum?"
          answer="Ja, wenn Ihr geschäftsmäßig auftretet, zum Beispiel als Laden, Verein oder mit Werbung (§ 5 Digitale-Dienste-Gesetz). Ins Impressum gehören Name, Anschrift und E-Mail-Adresse, dazu Rechtsform, vertretungsberechtigte Person, Registereintrag und Umsatzsteuer-ID, soweit vorhanden. Im Zweifel tragt es ein."
        />
        {/* AGB (Daria, 2026-11-11), freiwillig; Besucher sehen sie eingeklappt */}
        {showcase.termsReady ? (
          <View ref={termsRef} collapsable={false}>
            <RichTextField label="AGB" value={form.terms} onChange={set('terms')} maxLength={20000} helperText={reach.contact} {...autosave('terms')} />
          </View>
        ) : null}
      </FieldGroup>

      </>
      )}

      {area === 'aussehen' ? (
      <>
      <LiveSave tick={saveTick} persist={persist} />
      <FieldGroup heading label="Services">
        <SwitchRow
          label="Services einklappen"
          description={
            servicesCollapsed
              ? 'Besucher:innen sehen nur die Überschrift und klappen die Services mit einem Fingertipp auf.'
              : 'Die Services stehen offen auf der Seite.'
          }
          value={servicesCollapsed}
          onValueChange={(on) => {
            setServicesCollapsed(on);
            requestSave('services');
          }}
        />
      </FieldGroup>
      <FieldGroup heading label="Farbe der öffentlichen Seite">
        <Text style={styles.meta}>Hintergrund von kiezcoins.de/s/{showcase.slug}. Die Schrift wird automatisch hell oder dunkel. In der App bleibt das Schaufenster im App-Look.</Text>
        <View style={styles.swatches}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: !bgColor }}
            accessibilityLabel={t('Standard')}
            onPress={() => {
              setBgColor('');
              requestSave('farbe');
            }}
            style={[styles.swatch, styles.swatchDefault, !bgColor && [styles.swatchOn, { borderColor: accent }]]}
          >
            <Text style={styles.swatchText}>Standard</Text>
          </Pressable>
          {BG_PALETTE.map((c) => (
            <Pressable
              key={c.hex}
              accessibilityRole="button"
              accessibilityState={{ selected: bgColor.toUpperCase() === c.hex }}
              accessibilityLabel={t(c.name)}
              onPress={() => {
                setBgColor(c.hex);
                requestSave('farbe');
              }}
              style={[styles.swatch, { backgroundColor: c.hex }, bgColor.toUpperCase() === c.hex && [styles.swatchOn, { borderColor: accent }]]}
            />
          ))}
        </View>
        <TextField
          label="Eigene Farbe"
          value={bgColor}
          onChangeText={(v) => setBgColor(v.trim().startsWith('#') || !v.trim() ? v.trim() : `#${v.trim()}`)}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={7}
          placeholder="#DCE1FF"
          error={bgOk ? undefined : 'Bitte so: #DCE1FF'}
          {...autosave('farbe')}
        />
        {/* HSL-Rad und Vorschau (Daria, 2026-11-10) */}
        <ColorWheel value={bgColor || PAGE_DEFAULT} onChange={setBgColor} onDone={() => requestSave('farbe')} />
        <Text style={styles.meta}>Vorschau</Text>
        <PagePreview bg={bgOk && bgColor ? bgColor : PAGE_DEFAULT} name={form.name} about={form.about} kiez={form.kiez} cover={cover} logo={logo ?? undefined} />
      </FieldGroup>
      </>
      ) : null}

      {/* Leute einladen (2026-11-23): erreichbar über die Sichtbarkeit „Etwas exklusiver“ oder „Konspirativ“ */}
      {area === 'sichtbarkeit' && showcase.visibility === 'public' ? (
        <Notice message="Dein Schaufenster ist „Demokratisch“, alle sehen es. Eine Einladung brauchst Du erst bei „Etwas exklusiver“ oder „Konspirativ“." />
      ) : null}
      {area === 'sichtbarkeit' && showcase.visibility !== 'public' ? (
        <FieldGroup heading label="Zum Folgen einladen">
          {/* „Link zum Folgen“ statt „Einladungslink“: Wer folgt, ist kein Gruppenmitglied, der Link der Gruppe holt dagegen
              in die Gruppe. Früher „Gäste“, seit „Folgen auf Anfrage“ (Daria, 2026-12-01) heißen sie Follower:innen. */}
          <Notice message={`${t(LEVEL_WORD[showcase.visibility])}: ${showcaseLevelText(showcase.visibility, allGroups.find((g) => g.id === showcase.groupId)?.name ?? showcase.name, t)}`} />
          <CopyField label="Link zum Folgen" value={link} />
          <CopyField label="Code" value={showcase.inviteCode} />
          <Button
            label="Einladung teilen"
            variant="secondary"
            icon="friends"
            onPress={() =>
              shareText(
                [t('Komm in unser Schaufenster „{name}“ bei KiezCoins. Mit diesem Link bist Du dabei:', { name: showcase.name }), link, t('Oder mit dem Code:'), showcase.inviteCode].join(
                  '\n',
                ),
              )
            }
          />
        </FieldGroup>
      ) : null}

      {area === 'adresse' && !(showcase.seoReady && showcase.visibility === 'public') ? (
        <Notice message="Eine eigene Adresse und Angaben für Suchmaschinen gibt es, wenn auf der Seite „Schaufenster“ die Sichtbarkeit „Demokratisch“ gewählt ist." />
      ) : null}
      {area === 'adresse' && showcase.seoReady && showcase.visibility === 'public' ? (
        <FieldGroup heading label="Adresse">
          <TextField
            label="Adresse der öffentlichen Seite"
            value={slug}
            // Kleinbuchstaben, Leerzeichen werden zu Bindestrichen
            onChangeText={(v) => setSlug(v.toLowerCase().replace(/\s+/g, '-'))}
            maxLength={SLUG_MAX}
            autoCapitalize="none"
            autoCorrect={false}
            error={slugMessage}
            helperText={
              slugChanged && slugState === 'frei'
                ? t('Die Adresse ist frei.')
                : 'Kleinbuchstaben, Zahlen und Bindestriche, 3 bis 40 Zeichen.'
            }
          />
          <Text noTranslate style={styles.address}>
            kiezcoins.de/s/{slug || '…'}
          </Text>
          <QuestionHint
            question="Was passiert mit meiner alten Adresse?"
            answer="Die alte Adresse leitet auf die neue weiter. Geteilte Links und QR-Codes funktionieren weiter. Niemand sonst kann Deine alte Adresse übernehmen."
          />
        </FieldGroup>
      ) : null}

      {area === 'adresse' && showcase.seoReady && showcase.visibility === 'public' ? (
        <FieldGroup heading label="In Suchmaschinen">
          <TextField
            label="Seitentitel"
            value={seoTitle}
            onChangeText={setSeoTitle}
            maxLength={SEO_TITLE_MAX}
            placeholder={autoTitle(form.name, form.kiez)}
            helperText={t('{n} von {max} Zeichen. Sichtbar sind meist die ersten 60.', { n: seoTitle.length, max: SEO_TITLE_MAX })}
          />
          <TextField
            label="Beschreibung"
            multiline
            value={seoDescription}
            onChangeText={setSeoDescription}
            maxLength={SEO_DESCRIPTION_MAX}
            placeholder={autoDescription(form.name, form.kiez, form.about)}
            helperText={t('{n} von {max} Zeichen. Sichtbar sind meist die ersten 155.', { n: seoDescription.length, max: SEO_DESCRIPTION_MAX })}
          />
          <QuestionHint
            question="Wofür brauche ich Seitentitel und Beschreibung?"
            answer="Suchmaschinen wie Google, Bing oder Ecosia zeigen beides in ihren Ergebnissen. Ein guter Titel nennt, was Du anbietest und wo. Die Beschreibung macht in ein bis zwei Sätzen Lust auf einen Besuch. Leere Felder füllt die App aus Name, Kiez und Kurztext."
          />
          <Text style={styles.meta}>Vorschau</Text>
          <SearchPreview
            slug={slug || showcase.slug}
            title={seoTitle.trim() || autoTitle(form.name, form.kiez)}
            description={seoDescription.trim() || autoDescription(form.name, form.kiez, form.about)}
          />
        </FieldGroup>
      ) : null}

      {area === 'sichtbarkeit' && requests.length ? (
        <FieldGroup heading label="Anfragen">
          {requests.map((r) => (
            <View key={r.userId} style={styles.row}>
              <Text noTranslate style={styles.name}>
                {r.handle}
              </Text>
              <Pressable onPress={() => answer(r.userId, false)} hitSlop={8} accessibilityRole="button">
                <Text style={styles.link}>Ablehnen</Text>
              </Pressable>
              <Button label="Annehmen" variant="secondary" onPress={() => answer(r.userId, true)} />
            </View>
          ))}
        </FieldGroup>
      ) : null}

      {area === 'posten' ? (
        <FieldGroup heading label="Wer darf posten?">
          {/* Fragen und Erklärungen stehen in der passenden Komponente, nie als grauer Text (Daria, 2026-11-18) */}
          <QuestionHint question="Wer darf Termine erstellen?" answer="Wer posten darf, darf auch Termine erstellen." />
          {/* Drei Stufen (Daria, 2026-12-01). Gäste und Folgende posten nie. Schalter je Mitglied nur bei „Team“. */}
          {postersLevel ? (
            <Segments
              tabs={[
                { key: 'founder', label: 'Nur ich' },
                { key: 'team', label: 'Team' },
                { key: 'group', label: 'Alle in der Gruppe' },
              ]}
              selectedKey={postersLevel}
              onChange={changePostersLevel}
              accent
            />
          ) : null}
          {postersLevel === 'founder' || postersLevel === 'group' ? null : group?.members.map((m) => {
            const me = m.userId === currentUserId;
            const user = users.find((u) => u.id === m.userId);
            return me || m.role === 'founder' ? null : (
              <SwitchRow
                key={m.userId}
                label={user?.name ?? t('Unbekannt')}
                value={!!posters[m.userId]}
                onValueChange={(allow) => togglePoster(m.userId, allow)}
              />
            );
          })}
          {group && group.members.length <= 1 && (postersLevel ?? 'team') === 'team' ? <PostersAlone /> : null}
        </FieldGroup>
      ) : null}
      {area === 'posten' && group && postersLevel !== 'founder' ? <InviteToGroup group={group} /> : null}

      {/* NFC-Sticker (Daria, 2026-12-01): derselbe Link wie im QR-Code der Visitenkarte, nur bei „Alle“ und online */}
      {NFC_STICKER && area === 'nfc' && !hasDigitalCard(showcase) ? (
        <Notice message="Einen NFC-Sticker gibt es, sobald Dein Schaufenster online ist und auf der Seite „Schaufenster“ die Sichtbarkeit „Demokratisch“ gewählt und der Schalter „Digitale Visitenkarte“ an ist." />
      ) : null}
      {NFC_STICKER && area === 'nfc' && hasDigitalCard(showcase) ? (
        <FieldGroup heading label="Digitale Visitenkarte">
          <NfcSticker
            link={cardLinks(showcase)?.codeLink ?? ''}
            getLink={async () => privateCardLinks(showcase, await createCardShareToken(showcase)).codeLink}
            ready={!!showcase.cardKey}
          />
        </FieldGroup>
      ) : null}

      {failed ? <Notice variant="warning" message={failed} /> : null}
      </SettingsSections>
    </SubScreen>
  );
}

/** Wie api/s.mjs (titelVon, beschreibungVon), damit die Vorschau zeigt, was ohne eigene Angaben erscheint */
const autoTitle = (name: string, kiez: string) => `${name.trim() || t('Dein Schaufenster')}${kiez.trim() ? ` in ${kiez.trim()}` : ''} – KiezCoins`;
function autoDescription(name: string, kiez: string, about: string): string {
  const short = about.replace(/\s+/g, ' ').trim();
  if (short) return short.length > 160 ? `${short.slice(0, 159).trimEnd()}…` : short;
  return `${name.trim() || t('Dein Schaufenster')}${kiez.trim() ? ` in ${kiez.trim()}` : ''}: Termine, Neuigkeiten und Infos bei KiezCoins.`;
}

/** So ungefähr sieht der Eintrag in einer Suchmaschine aus; lange Texte werden wie dort abgeschnitten */
function SearchPreview({ slug, title, description }: { slug: string; title: string; description: string }) {
  const cut = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value);
  return (
    <View style={styles.search} accessibilityLabel={t('Vorschau in Suchmaschinen')}>
      <Text noTranslate style={styles.searchUrl}>
        kiezcoins.de › s › {slug}
      </Text>
      <Text noTranslate style={styles.searchTitle} numberOfLines={1}>
        {cut(title, 60)}
      </Text>
      <Text noTranslate style={styles.searchText} numberOfLines={2}>
        {cut(description, 155)}
      </Text>
    </View>
  );
}

/** Standard-Hintergrund der öffentlichen Seite (website/seite.css, --bg) */
const PAGE_DEFAULT = '#FAFBEF';

/** Verkleinerte öffentliche Seite mit der gewählten Farbe; Schrift wie dort hell oder dunkel */
function PagePreview({ bg, name, about, kiez, cover, logo }: { bg: string; name: string; about: string; kiez: string; cover?: ImageSource; logo?: ImageSource }) {
  const c = readableOn(bg);
  return (
    <View style={[styles.preview, { backgroundColor: bg }]} accessibilityLabel={t('Vorschau der öffentlichen Seite')}>
      <Text noTranslate style={[styles.previewBrand, { color: c.text }]}>
        KiezCoins
      </Text>
      {cover ? <Image source={cover} style={styles.previewCover} contentFit="cover" /> : <View style={[styles.previewCover, { backgroundColor: c.surface }]} />}
      <View style={styles.previewHead}>
        {logo ? <Image source={logo} style={[styles.previewLogo, { borderColor: bg }]} contentFit="cover" /> : null}
        <Text noTranslate style={[styles.previewName, { color: c.text }]} numberOfLines={1}>
          {name || t('Dein Schaufenster')}
        </Text>
      </View>
      {kiez ? (
        <Text noTranslate style={[styles.previewSmall, { color: c.muted }]}>
          {kiez}
        </Text>
      ) : null}
      {about ? (
        <Text noTranslate style={[styles.previewText, { color: c.text }]} numberOfLines={2}>
          {about}
        </Text>
      ) : null}
      <View style={[styles.previewCard, { backgroundColor: c.surface }]}>
        <Text style={[styles.previewSmall, { color: c.dark ? '#A9B4FF' : '#5260E0' }]}>Termin</Text>
        <Text style={[styles.previewText, { color: c.text, fontFamily: font.semiBold }]}>Flohmarkt im Hof</Text>
      </View>
    </View>
  );
}

/**
 * Ergebnis der Kartensuche unter dem Feld „Adresse“ (2026-11-23). Gefunden: Die Person sieht, welchen Ort die Karte
 * meint, und bestätigt ihn, denn die Suche trifft manchmal daneben. Sonst bleibt „als Text speichern“: Die Seite zeigt
 * den Ort dann ohne Karte, Anfahrt und Kartenlink.
 */
function AddressCheck({
  check,
  busy,
  onSave,
  onRetry,
  onClose,
}: {
  check: AddressLookup & { address: string };
  busy: boolean;
  onSave: (coords: Coords | null) => void;
  onRetry: () => void;
  onClose: () => void;
}) {
  return (
    <View style={styles.addressCheck}>
      {check.status === 'found' ? (
        <Notice message={t('Auf der Landkarte gefunden: {place}. Stimmt das?', { place: check.label })} onClose={onClose} />
      ) : check.status === 'notFound' ? (
        <Notice
          variant="warning"
          message={t('Die Kartensuche findet „{address}“ nicht. Prüfe die Schreibweise oder speichere die Adresse als Text. Deine Seite zeigt sie dann ohne Kartenausschnitt, Kartenlink und Anfahrt.', { address: check.address })}
          onClose={onClose}
        />
      ) : (
        <Notice
          variant="warning"
          message="Die Kartensuche antwortet nicht. Das liegt am Kartendienst, nicht an Dir. Speichere die Adresse so lange als Text."
          onClose={onClose}
        />
      )}
      {check.status === 'found' ? <Button label="Ja, mit Kartenpunkt speichern" busy={busy} onPress={() => onSave(check.coords)} /> : null}
      {check.status === 'error' ? <Button label="Noch mal suchen" variant="secondary" busy={busy} onPress={onRetry} /> : null}
      <Button label="Als Text speichern" variant="secondary" disabled={busy} onPress={() => onSave(null)} />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  // Feld (mit dem Griff darin) und „Löschen ✕“ nebeneinander, die Pille auf Höhe des Eingabefelds
  linkItem: { flexDirection: 'row', alignItems: 'flex-start', gap: space[8] },
  linkField: { flex: 1 },
  linkRemove: { paddingTop: SIDE_PILL_TOP },
  linkList: { gap: space[8] },
  // Rechtsbündig, das Plus unter dem Kreuz von „Löschen ✕“ (ghostUnderPill)
  addLink: { alignSelf: 'flex-end', marginRight: -ghostUnderPill(space[24]), marginTop: -space[8], marginBottom: space[8] },
  addLinkDesk: { marginRight: -ghostUnderPill(space[12]) },
  addressBlock: { gap: space[12] },
  addressCheck: { gap: space[8] },
  pictures: { flexDirection: 'row', alignItems: 'flex-start', gap: space[16] },
  // Rechts oben neben den Bildern, ohne sie zu verschieben
  picturesMark: { position: 'absolute', top: 0, right: 0 },
  meta: { ...text.caption, color: color.text.secondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  name: { ...text.body, flex: 1, color: color.text.primary },
  link: { ...text.caption, color: color.text.secondary, textDecorationLine: 'underline' },
  preview: { gap: space[6], padding: space[12], borderRadius: radius.md, borderWidth: 1, borderColor: color.bg.surface },
  previewBrand: { ...text.labelXs, alignSelf: 'flex-end' },
  // Ecken rechteckig wie auf der öffentlichen Seite
  previewCover: { width: '100%', aspectRatio: 16 / 9 },
  // Logo rechts, Name links daneben und linksbündig, wie auf der öffentlichen Seite
  previewHead: { flexDirection: 'row-reverse', alignItems: 'flex-end', gap: space[8], marginTop: -space[20], paddingRight: space[8] },
  previewLogo: { width: 36, height: 36, borderRadius: 18, borderWidth: 3, alignSelf: 'flex-start' },
  // Beginnt unter dem Titelbild, damit ein langer Name nach unten umbricht
  previewName: { ...text.photoTitle, flex: 1, alignSelf: 'flex-start', marginTop: space[20] + space[6] },
  previewSmall: { ...text.tag },
  previewText: { ...text.caption },
  previewCard: { padding: space[8], borderRadius: radius.post, gap: space[2], marginTop: space[4] },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8] },
  swatch: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: color.text.secondary },
  swatchDefault: { width: 'auto', paddingHorizontal: space[12], justifyContent: 'center', backgroundColor: color.bg.surface },
  swatchOn: { borderWidth: 3 },
  swatchText: { ...text.caption, color: color.text.primary },
  address: { ...text.body, color: color.text.primary },
  search: { gap: space[2], padding: space[12], borderRadius: radius.md, backgroundColor: color.bg.surface },
  searchUrl: { ...text.caption, color: color.text.secondary },
  searchTitle: { ...text.bodyStrong, color: color.accent.primary },
  searchText: { ...text.caption, color: color.text.primary },
}));
