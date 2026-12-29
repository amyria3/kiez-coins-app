import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@kiezcoins/daten/lib/supabase';
import { eventTime, type SingleEvent } from '@kiezcoins/daten/data/calendar';
import { WEB_APP_URL } from './groups';
import { dayName } from './katerRoutine';
import type { Coords } from '@kiezcoins/daten/data/location';
import { noteCardMail } from './cardMailLog';
import { cleanPaymentLinks } from './paymentLinks.mjs';
import { LEVEL_WORD } from './privacy';
import { openCardLink, withDevice } from './cardLink';
import { CARD_ONLY_FIELDS, cleanCardKey, showsMoreThan, withCardKey } from './cardOnly.mjs';
import { personCardLinks } from './teamCard.mjs';
import { localDate } from '@kiezcoins/daten/data/reminders';
import { useExtrasShown } from './features';
import { useFeature } from './unlock';
import { errorText, isPrivateShowcasePhoto, photoUrl, showcaseVisibilityOf, signPhotos, syncShowcasePhotos, uploadPhoto } from './remote';
import { useStore } from './store';
import { t } from '@kiezcoins/sprache/texts';
import { merkeGrenze } from '@kiezcoins/daten/lib/grenze';
import type { ImageSource } from './types';

/** Zahlungslink im Schaufenster: Titel, Betrag (frei, z. B. „24 €“) und Link zum Anbieter */
export type PaymentLink = { title: string; amount?: string; url: string };

/**
 * Schaufenster, Bau ohne Geld, erster Teil (Daria, 2026-11-10; Plan: Documentation, kiez-coins/offen/2026-11-10_offen_schaufenster.md).
 * Migration 20261110000400_schaufenster. Erstmal nur für Moderatorinnen sichtbar (useShowcaseEnabled).
 */
/**
 * Stufen des Schaufensters (Daria, 02.12.2026, Regel-Doc S4, Migration 20261202000400): 'public' „Demokratisch“,
 * 'invite' „Etwas exklusiver“ (auffindbar, Folgen auf Anfrage), 'hidden' „Konspirativ“ (nicht auffindbar, nur Eingeladene).
 */
export type Visibility = 'public' | 'invite' | 'hidden';
/** Namen der Stufen, in dieser Reihenfolge in der Auswahl */
/** Wörter aus data/privacy.ts, der einen Quelle für Stufen (Daria, 03.12.2026) */
export const VISIBILITY_LABELS: Record<Visibility, string> = { public: LEVEL_WORD.public, invite: LEVEL_WORD.invite, hidden: LEVEL_WORD.hidden };

export type Showcase = {
  id: string;
  groupId: string;
  name: string;
  slug: string;
  logo?: ImageSource;
  cover?: ImageSource;
  about?: string;
  /** Services als formatierbarer Text (data/richText.ts, Daria, 2026-11-10) */
  services?: string;
  /** Services eingeklappt zeigen (Gründer:in entscheidet, Migration 20261110000800) */
  servicesCollapsed: boolean;
  /** Hintergrund der öffentlichen Seite, „#RRGGBB“ (Migration 20261110000900) */
  bgColor?: string;
  kiez?: string;
  /** Nur für Menschen mit Zugang (showcase_private); sonst leer */
  address?: string;
  /** Kontakt-Mail (Daria, 2026-11-17, Migration 20261117000200); wie die Adresse nur über showcase_private */
  email?: string;
  /** Telefonnummer (Daria, 2026-11-24, Migration 20261124000100); wie die Mail nur über showcase_private */
  phone?: string;
  /** Punkt der Adresse für die Karte auf der öffentlichen Seite (Daria, 2026-11-18); wie die Adresse nur über showcase_private */
  coords?: Coords;
  /** Bis zu 10 Links (Daria, 2026-11-10: „mehr Links“) */
  links: string[];
  openingHours?: string;
  imprint?: string;
  /** AGB, formatierbarer Text (Migration 20261111000100); nur über loadShowcase geladen */
  terms?: string;
  /** Angaben sind geladen (loadDetails, auch Services, Links, Zeiten, Impressum): Nur dann speichert das Formular */
  termsReady: boolean;
  /** Titel und Beschreibung für Suchmaschinen (Migration 20261111000200); leer erzeugt api/s.mjs beides selbst */
  seoTitle?: string;
  seoDescription?: string;
  /** Titel, Beschreibung und Adresse sind geladen: Nur dann zeigt und speichert das Formular sie */
  seoReady: boolean;
  /** Link zur Buchungsseite, z. B. bei Cal.com (Daria, 2026-11-18, Migration 20261118000600); nur über loadShowcase geladen */
  bookingUrl?: string;
  /** Buchungslink ist geladen: Nur dann zeigt und speichert das Formular ihn */
  bookingReady: boolean;
  /** Zahlungslinks (Daria, 2026-11-23, Migration 20261123000300); nur über loadShowcase geladen */
  paymentLinks: PaymentLink[];
  /** Zahlungslinks sind geladen: Nur dann zeigt und speichert das Formular sie */
  paymentReady: boolean;
  visibility: Visibility;
  /** Bezahlt: Die Grenze von 50 löscht nichts (plan_until in der Zukunft) */
  paid: boolean;
  /** Die angemeldete Person hat die Gruppe gegründet; nur von myShowcases gesetzt (Inhalte und Einstellungen ändern) */
  founder?: boolean;
  /** Schalter der Gruppe (Migration 20261110001600), aus `showcase_schalter`; ohne Antwort alles an */
  switches: ShowcaseSwitches;
  /** Nur für das Team (showcase_private); sonst leer */
  inviteCode: string;
  /**
   * Angaben, bei denen „Für alle sichtbar, auch im Web“ aus ist (Daria, 2026-12-01, Migrationen 20261201000700 und
   * 20261201000800): Adresse, Mail, Telefon (`cardOnly`) und Links (`cardOnlyLinks`, genauer Wortlaut). Sie sehen nur
   * Team und Follower:innen, dazu die Visitenkarte mit Schlüssel. Nur das Team bekommt die Wahl selbst.
   */
  cardOnly: CardOnlyField[];
  cardOnlyLinks: string[];
  /** Beides ist geladen (Migration ausgeführt, Team): Nur dann zeigt das Formular die Wahl und speichert sie */
  cardReady: boolean;
  /** Geheimer Schlüssel der Karte (`?k=`); das Team hat ihn, Gäste, wenn sie die Karte damit geöffnet haben */
  cardKey?: string;
  /** Dieses Gerät sieht über den frischen Link 2 Std. lang mehr als später (FIRST_DEVICE_CARD_LINK in privacy.ts) */
  cardTemporary?: boolean;
  /**
   * Link zur Digitalen Visitenkarte, mit dem diese Person die Karte geöffnet hat (`?k=`). Andere geben genau diesen
   * weiter (Maria Arkadieff, 2026-12-09, Fund 2): Bei „Etwas exklusiver“ zeigt er die Karte ohne Ausgeblendetes, ohne
   * ihn gibt es nur den Rahmen. Nie der alte dauerhafte Schlüssel des Teams.
   */
  linkKey?: string;
  /**
   * Nur der Rahmen von „Etwas exklusiver“ (showcase_frame, Migration 20261209001100): Name, Logo, Kurztext und Kiez,
   * keine Angaben. So sehen Gäste ohne Link, was Angemeldete ohne Einladung sehen (Maria Arkadieff, 2026-12-09).
   */
  frameOnly?: boolean;
  /**
   * Angaben, die die Gründer:in auf ihrer Personenkarte ausgeblendet hat und die deshalb auch im Schaufenster verborgen
   * bleiben (showcase_founder_hidden, Migration 20261209001100). Nur fürs Team, für den Satz unter dem Feld.
   */
  founderHidden?: CardOnlyField[];
  /** Es gibt eine Kontakt-Mail, auch wenn sie nur auf der Karte steht („Kontakt schicken“ geht trotzdem an sie) */
  contactMail?: boolean;
  /**
   * Personenkarte (Daria, 2026-12-01, Migration 20261201000800): Die Karte zeigt diese Person mit dem Schaufenster als
   * Rahmen. Ohne: die Karte des Schaufensters. Gesetzt von data/teamCards.ts.
   */
  person?: TeamCardPerson;
  /**
   * Karte ohne Schaufenster (Daria, 02.12.2026, V2): nur die Person, kein Rahmen, nichts zu folgen. Dann ist dies eine
   * Hülle aus `personShell` (data/teamCards.ts), id und Kurzname sind leer.
   */
  standalone?: boolean;
};

export type CardOnlyField = (typeof CARD_ONLY_FIELDS)[number];

/** Eine Personenkarte (team_cards, Migration 20261201000800): was die Person selbst einträgt */
export type TeamCardPerson = {
  id: string;
  /** Kurzname der Person in der Adresse /s/<kurzname>/<person> */
  slug: string;
  /** Geheimer Schlüssel der Personenkarte (`?k=`) */
  cardKey: string;
  name: string;
  role?: string;
  photo?: ImageSource;
  /** Pfad des Fotos im Speicher, zum Speichern ohne neues Hochladen */
  photoPath?: string;
  email?: string;
  phone?: string;
  links: string[];
  /** Die Gründer:in hat die Karte ausgeschaltet */
  enabled: boolean;
  /**
   * Angaben aus dem Schaufenster übernommen und abgeglichen (Daria, 02.12.2026, Migration 20261202000200): Name kommt
   * vom Schaufenster, Mail, Telefon, Foto und eigene Links bleiben leer, die Karte zeigt dafür die des Schaufensters.
   */
  fromShowcase?: boolean;
  /** Bezug der Karte (Daria, 02.12.2026, V2): Gruppe, deren Mitglied die Person ist; ohne: Karte ohne Bezug */
  groupId?: string;
  /** Schaufenster dieser Gruppe, wenn es eines gibt; es gibt der Karte den Rahmen */
  showcaseId?: string;
  /** Für die Öffentlichkeit ausgeblendet (Migration 20261202000800); der Teilen-Link zeigt sie trotzdem */
  hidden?: ('email' | 'phone')[];
  /** Ausgeblendete eigene Links, als Link selbst gespeichert */
  hiddenLinks?: string[];
};

/**
 * Drei Schalter pro Gruppe (Daria, 2026-11-10), über die Feature-Freischaltung:
 * `online` (Feature `schaufenster`): aus heißt offline, nur Mitglieder sehen es.
 * `posten` (Feature `schaufenster_posten`): Posts und Termine anlegen.
 * `mehr` (Feature `schaufenster_mehr`): alle Einträge statt der 30 neuesten.
 */
/**
 * `karte`: Digitale Visitenkarte an (Daria, 2026-12-01: „Nicht jede Gruppe braucht eine digitale Visitenkarte“,
 * Migration 20261201001000). Fehlt, wenn die Datenbank keinen Wert liefert (Beispielmodus); dann gibt es keinen Schalter.
 */
export type ShowcaseSwitches = { online: boolean; posten: boolean; mehr: boolean; karte?: boolean };
export const ALL_ON: ShowcaseSwitches = { online: true, posten: true, mehr: true };

export type ShowcaseAccess = {
  /** Gründer:in der Gruppe */
  founder: boolean;
  /** Darf posten und Termine anlegen */
  team: boolean;
  /** Sieht Posts und Termine */
  canSee: boolean;
  following: boolean;
  /** Eigene Anfrage bei „Auf Anfrage“ */
  request?: 'requested' | 'accepted';
};

export type ShowcaseEvent = {
  id: string;
  title: string;
  body?: string;
  image?: ImageSource;
  startsAt: string;
  endsAt?: string;
  location?: string;
  cancelled: boolean;
  createdAt: string;
  saved: boolean;
  /** Herzen, ein einfacher Zähler; auch ohne Konto (Migration 20261110000500_termin_herzen) */
  likes: number;
};

export type ShowcasePost = { id: string; title: string; body: string; type: string; image?: ImageSource; createdAt: string };

export type ShowcaseEntry = { kind: 'post'; post: ShowcasePost } | { kind: 'event'; event: ShowcaseEvent };

/** Sichtbar sind die 30 neuesten Einträge, Posts und Termine zusammen (Daria, 2026-11-10) */
export const VISIBLE_ENTRIES = 30;
/** Mit „Mehr Posts zeigen“ (Schalter `mehr`) alle Einträge; die Obergrenze schützt nur die Abfrage. */
export const ALL_ENTRIES = 200;

type Row = {
  id: string;
  group_id: string;
  name: string;
  slug: string;
  logo_path: string | null;
  cover_path: string | null;
  about: string | null;
  services_collapsed: boolean | null;
  bg_color: string | null;
  kiez: string | null;
  visibility: Visibility;
  plan_until: string | null;
};

/**
 * Lesbare Spalten (Migration 20261110000600): Adresse, Ort und Einladungscode liefert nur showcase_private,
 * damit Menschen ohne Zugang sie nicht sehen. Services, Links, Öffnungszeiten, Impressum, AGB, Buchungs- und
 * Zahlungslinks liefert `showcase_details` (loadDetails), seit „Auf Anfrage“ auch diese Angaben versteckt
 * (Daria, 2026-12-01, Migration 20261201000300).
 */
const COLUMNS = 'id, group_id, name, slug, logo_path, cover_path, about, services_collapsed, bg_color, kiez, visibility, plan_until';
type Private = {
  address: string | null;
  lat: number | null;
  lng: number | null;
  email: string | null;
  phone?: string | null;
  invite_code: string | null;
  card_only?: string[];
  card_only_links?: string[];
  card_key?: string;
} | null;

/** Links für Logo und Titelbild im privaten Speicher holen, bevor `toShowcase` sie braucht (`isPrivateShowcasePhoto`) */
const signShowcaseRows = (rows: Pick<Row, 'logo_path' | 'cover_path'>[]) => signPhotos(rows.flatMap((r) => [r.logo_path, r.cover_path]));

const toShowcase = (r: Row): Showcase => ({
  id: r.id,
  groupId: r.group_id,
  name: r.name,
  slug: r.slug,
  logo: photoUrl(r.logo_path),
  cover: photoUrl(r.cover_path),
  about: r.about ?? undefined,
  servicesCollapsed: !!r.services_collapsed,
  bgColor: r.bg_color ?? undefined,
  kiez: r.kiez ?? undefined,
  links: [],
  visibility: r.visibility,
  paid: !!r.plan_until && (r.plan_until === 'infinity' || new Date(r.plan_until).getTime() > Date.now()),
  switches: ALL_ON,
  inviteCode: '',
  termsReady: false,
  seoReady: false,
  bookingReady: false,
  paymentLinks: [],
  paymentReady: false,
  cardOnly: [],
  cardOnlyLinks: [],
  cardReady: false,
});

type DetailsRow = {
  services?: string | null;
  website?: string | null;
  links?: string[] | null;
  opening_hours?: string | null;
  imprint?: string | null;
  terms?: string | null;
  booking_url?: string | null;
  payment_links?: unknown;
};

/**
 * Angaben laden: Services, Links, Öffnungszeiten, Impressum, AGB, Buchungs- und Zahlungslinks (Daria, 2026-12-01,
 * „Auf Anfrage“). `showcase_details` gibt sie nur an Team und Gäste, sonst bleibt alles leer. Bei einem Fehler bleiben die Felder
 * „nicht geladen“, damit das Formular nichts überschreibt.
 */
async function fetchDetails(id: string): Promise<DetailsRow | null> {
  const { data, error } = await supabase.rpc('showcase_details', { p_showcase: id });
  return error ? null : ((data as DetailsRow | null) ?? {});
}

async function loadDetails(showcase: Showcase): Promise<void> {
  const d = await fetchDetails(showcase.id);
  if (!d) return;
  showcase.services = d.services ?? undefined;
  showcase.links = d.links?.length ? d.links : d.website ? [d.website] : [];
  showcase.openingHours = d.opening_hours ?? undefined;
  showcase.imprint = d.imprint ?? undefined;
  showcase.terms = d.terms ?? undefined;
  showcase.termsReady = true;
  showcase.bookingUrl = d.booking_url ?? undefined;
  showcase.bookingReady = true;
  showcase.paymentLinks = cleanPaymentLinks(d.payment_links);
  showcase.paymentReady = true;
}

/** Titel und Beschreibung für Suchmaschinen laden; klappt das nicht, bleiben sie unverändert */
async function loadSeo(showcase: Showcase): Promise<void> {
  const { data, error } = await supabase.from('showcases').select('seo_title, seo_description').eq('id', showcase.id).maybeSingle();
  if (error) return;
  const row = data as { seo_title: string | null; seo_description: string | null } | null;
  showcase.seoReady = true;
  showcase.seoTitle = row?.seo_title ?? undefined;
  showcase.seoDescription = row?.seo_description ?? undefined;
}

// ---------- Anfreunden über das Schaufenster (Daria, 2026-11-17, Migration 20261117000500) ----------

/** Schalter „Freundschaftsanfragen über das Schaufenster“ der Gründer:in; undefined ohne Antwort */
export async function loadFriendRequestsSwitch(id: string): Promise<boolean | undefined> {
  const { data, error } = await supabase.from('showcases').select('friend_requests').eq('id', id).maybeSingle();
  if (error || !data) return undefined;
  return (data as { friend_requests: boolean }).friend_requests;
}

/** Schalter sofort speichern; false bei einem Fehler */
export async function setFriendRequestsSwitch(id: string, on: boolean): Promise<boolean> {
  const { error } = await supabase.from('showcases').update({ friend_requests: on }).eq('id', id);
  return !error;
}

// ---------- Adresse, Mail und Telefon verschwommen zeigen (Maria Arkadieff, 26.12.2026, Migration 20261227000100) ----------

/** true: verschwommen bis zum Antippen (Standard); undefined, solange die Spalte fehlt (dann kein Schalter) */
export async function loadContactVeiled(id: string): Promise<boolean | undefined> {
  const { data, error } = await supabase.from('showcases').select('contact_veiled').eq('id', id).maybeSingle();
  if (error || !data) return undefined;
  return (data as { contact_veiled: boolean | null }).contact_veiled !== false;
}

/** Schalter sofort speichern; false bei einem Fehler */
export async function setContactVeiled(id: string, on: boolean): Promise<boolean> {
  const { error } = await supabase.from('showcases').update({ contact_veiled: on }).eq('id', id);
  return !error;
}

// ---------- Funktionen: Kalender-Abo und Bei Google und anderen Suchmaschinen finden lassen (2026-11-23, Migration 20261123000200) ----------

export type ShowcaseFunctions = { calendarFeed: boolean; searchListing: boolean };

/** Beide Schalter; null, wenn nichts zurückkommt (dann blendet die App sie aus) */
export async function loadShowcaseFunctions(id: string): Promise<ShowcaseFunctions | null> {
  const { data, error } = await supabase.from('showcases').select('calendar_feed, search_listing').eq('id', id).maybeSingle();
  if (error || !data) return null;
  const row = data as { calendar_feed: boolean | null; search_listing: boolean | null };
  return { calendarFeed: row.calendar_feed !== false, searchListing: row.search_listing !== false };
}

/** Einen Schalter sofort speichern; false bei einem Fehler */
export async function setShowcaseFunction(id: string, key: keyof ShowcaseFunctions, on: boolean): Promise<boolean> {
  const { error } = await supabase
    .from('showcases')
    .update(key === 'calendarFeed' ? { calendar_feed: on } : { search_listing: on })
    .eq('id', id);
  return !error;
}

/**
 * Buchungslink für den Schalter „Online-Buchung“ (2026-11-23): der Link, `null` ohne Link, `undefined` solange die
 * Spalte fehlt (Migration 20261118000600) oder nichts zurückkommt; dann blendet die App den Schalter aus.
 */
export async function loadBookingUrl(id: string): Promise<string | null | undefined> {
  const d = await fetchDetails(id);
  if (!d || !('booking_url' in d)) return undefined;
  return d.booking_url ?? null;
}

/** Buchungslink sofort speichern, `null` entfernt ihn; false bei einem Fehler */
export async function setBookingUrl(id: string, url: string | null): Promise<boolean> {
  const { error } = await supabase.from('showcases').update({ booking_url: url?.trim() || null }).eq('id', id);
  return !error;
}

/**
 * Zahlungslinks für den Schalter „Bezahlen“ unter „Funktionen“ (Daria, 2026-11-24, wie die Online-Buchung): die Links,
 * `undefined`, wenn nichts zurückkommt; dann fehlt der Schalter.
 */
export async function loadPaymentLinks(id: string): Promise<PaymentLink[] | undefined> {
  const d = await fetchDetails(id);
  if (!d || !('payment_links' in d)) return undefined;
  return cleanPaymentLinks(d.payment_links);
}

/** Zahlungslinks sofort speichern, eine leere Liste entfernt alle; leere Zeilen fallen weg. false bei einem Fehler */
export async function setPaymentLinks(id: string, links: { title: string; amount?: string; url: string }[]): Promise<boolean> {
  const { error } = await supabase.from('showcases').update({ payment_links: cleanPaymentLinks(links) }).eq('id', id);
  return !error;
}

/**
 * Stufe sofort speichern (Daria, 02.12.2026, S4 und X2). `keep`: beim Wechsel weg von „Demokratisch“ die bisherigen
 * Follower:innen mitnehmen. Demokratisch meldet die Seite an die Suchmaschinen wie beim Speichern unter „Inhalte
 * bearbeiten“. Wirft mit lesbarer Meldung.
 */
export async function setShowcaseVisibility(s: Showcase, visibility: Visibility, keep = true): Promise<void> {
  const { error } = await supabase.rpc('set_showcase_visibility', { p_showcase: s.id, p_visibility: visibility, p_keep: keep });
  if (error) throw new Error(errorText(error));
  // Bilder in den Speicher, den die neue Stufe verlangt. Scheitert das, bleibt die Stufe gespeichert; beim nächsten
  // Öffnen durch die Gründer:in versucht loadShowcase es wieder.
  const { data: auth } = await supabase.auth.getUser();
  if (auth.user) await syncShowcasePhotos(s.id, auth.user.id).catch((e) => console.warn('Bilder des Schaufensters nicht umgezogen', e));
  if (visibility === 'public') notifySearchEngines(s.slug);
}

/** Wie viele folgen, ohne zur Gruppe zu gehören (für die Frage beim Wechsel). 0, wenn nicht ladbar. */
export async function loadOutsideFollowers(id: string): Promise<number> {
  const { data, error } = await supabase.rpc('showcase_outside_followers', { p_showcase: id });
  return error || typeof data !== 'number' ? 0 : data;
}

/** Zeigt das Schaufenster den Knopf „Mit … anfreunden“? Ohne Antwort nicht. */
export async function acceptsFriends(id: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('showcase_accepts_friends', { p_showcase: id });
  return !error && data === true;
}

/**
 * Öffentliches Schaufenster nach Kurzname, auch ohne Anmeldung (public_showcase, nur Sichtbarkeit „Alle“ und online).
 * Für die Digitale Visitenkarte unter app.kiezcoins.de/s/<kurzname>/visitenkarte: Gäste sehen dieselbe Karte wie
 * Mitglieder (Daria, 2026-11-23: eine Komponente für App und Web). Ohne Treffer null.
 * Im Web hat public/start.js die Daten schon beim Start angefragt; die Antwort gilt einmal.
 * `cardFields: false`: ohne die Angaben nur für die Karte, so wie andere die Karte weitergeben (Maria Arkadieff,
 * 09.12.2026: „OHNE die ausgeblendeten Daten …, also wie der abgelaufene Link halt“). Der Schlüssel öffnet dann nur den
 * Rahmen bei „Etwas exklusiver“.
 */
export async function loadPublicShowcase(slug: string, key?: string, { cardFields = true }: { cardFields?: boolean } = {}): Promise<Showcase | null> {
  let data: unknown = null;
  const early = typeof window !== 'undefined' ? (window as { __kiezCard?: { slug: string; data: Promise<unknown> } }).__kiezCard : undefined;
  if (early?.slug === slug) {
    (window as { __kiezCard?: unknown }).__kiezCard = undefined;
    data = await early.data;
  }
  if (!data) {
    const res = await supabase.rpc('public_showcase', { p_slug: slug });
    if (res.error) return null;
    data = res.data;
  }
  // „Etwas exklusiver“: Fremde sehen das Schaufenster nicht, mit gültigem Schlüssel aber seine Karte (Migration
  // 20261207000500_karte_bei_etwas_exklusiver)
  const cardKey = cleanCardKey(key);
  if (!data && cardKey) {
    const res = await supabase.rpc('showcase_card_by_key', { p_slug: slug, p_key: cardKey });
    if (res.error) return null;
    data = res.data;
  }
  // Ohne Link oder mit einem, der nicht passt: der Rahmen, wie ihn Angemeldete ohne Einladung sehen (Maria Arkadieff,
  // 2026-12-09, Fund 2). Bei einem Fehler bleibt es bei null.
  if (!data) {
    const res = await supabase.rpc('showcase_frame', { p_slug: slug });
    data = res.error ? null : res.data;
  }
  if (!data) return null;
  const r = data as Omit<Row, 'group_id' | 'visibility' | 'plan_until'> &
    Pick<DetailsRow, 'services' | 'website' | 'links' | 'opening_hours' | 'imprint'> & {
      address: string | null;
      email: string | null;
      phone?: string | null;
      contact_mail?: boolean;
      card_enabled?: boolean;
      nur_rahmen?: boolean;
    };
  const frame: Showcase = {
    ...toShowcase({ ...r, group_id: '', visibility: 'public', plan_until: null }),
    services: r.services ?? undefined,
    links: r.links?.length ? r.links : r.website ? [r.website] : [],
    openingHours: r.opening_hours ?? undefined,
    imprint: r.imprint ?? undefined,
    address: r.address ?? undefined,
    email: r.email ?? undefined,
    phone: r.phone ?? undefined,
    contactMail: r.contact_mail ?? !!r.email,
    // Karte an oder aus (Migration 20261201001000); fehlt der Wert, gibt es die Karte
    switches: { ...ALL_ON, karte: r.card_enabled !== false },
    frameOnly: r.nur_rahmen === true,
    linkKey: linkKeyOf(cardKey),
  };
  return cardFields && !frame.frameOnly ? addCardFields(frame, key) : frame;
}

/** Nur ein Link zur Digitalen Visitenkarte (64 Zeichen) wird weitergegeben, nie ein alter 16-stelliger Schlüssel */
const linkKeyOf = (key: string | undefined): string | undefined => (key && key.length === 64 ? key : undefined);

type CardByKeyRow = Pick<DetailsRow, 'services' | 'website' | 'links' | 'opening_hours' | 'imprint' | 'terms' | 'booking_url' | 'payment_links'> & {
  address: string | null;
  lat: number | null;
  lng: number | null;
  email: string | null;
  phone: string | null;
  contact_mail?: boolean;
};

/**
 * Angemeldet mit Link (Maria Arkadieff, 2026-12-09, Fund 4: „Rollen addieren sich“): mindestens die Karte, die ein Gast
 * mit diesem Link sieht (showcase_card_by_key, ohne Ausgeblendetes), dazu, was die eigene Rolle sieht. Was die Rolle
 * hat, bleibt; fehlt etwas, kommt es aus der Karte. Falscher Link, Fehler oder ältere Datenbank: unverändert.
 */
export async function withGuestCard(showcase: Showcase, key: string | undefined): Promise<Showcase> {
  const k = linkKeyOf(cleanCardKey(key));
  if (!k) return showcase;
  const { data, error } = await supabase.rpc('showcase_card_by_key', { p_slug: showcase.slug, p_key: k });
  const r = data as CardByKeyRow | null;
  if (error || !r) return showcase;
  const cardLinks = r.links?.length ? r.links : r.website ? [r.website] : [];
  return {
    ...showcase,
    services: showcase.services ?? r.services ?? undefined,
    openingHours: showcase.openingHours ?? r.opening_hours ?? undefined,
    imprint: showcase.imprint ?? r.imprint ?? undefined,
    terms: showcase.terms ?? r.terms ?? undefined,
    bookingUrl: showcase.bookingUrl ?? r.booking_url ?? undefined,
    paymentLinks: showcase.paymentLinks.length ? showcase.paymentLinks : cleanPaymentLinks(r.payment_links),
    address: showcase.address ?? r.address ?? undefined,
    coords: showcase.coords ?? (typeof r.lat === 'number' && typeof r.lng === 'number' ? { latitude: r.lat, longitude: r.lng } : undefined),
    email: showcase.email ?? r.email ?? undefined,
    phone: showcase.phone ?? r.phone ?? undefined,
    links: [...new Set([...cardLinks, ...showcase.links])],
    contactMail: showcase.contactMail || !!r.contact_mail,
    linkKey: k,
  };
}

export type ShowcaseFriendResult = 'sent' | 'friends' | 'own';

/** Freundschaftsanfrage an die Person, die das Schaufenster angelegt hat. Wirft mit lesbarer Meldung. */
export async function requestShowcaseFriend(id: string): Promise<ShowcaseFriendResult> {
  const { data, error } = await supabase.rpc('request_showcase_friend', { p_showcase: id });
  if (error) throw new Error(error.message);
  return data as ShowcaseFriendResult;
}

/** Schalter der Gruppe; ohne Antwort ist alles an */
export async function showcaseSwitches(id: string): Promise<ShowcaseSwitches> {
  const { data, error } = await supabase.rpc('showcase_schalter', { p_showcase: id });
  if (error || !data) return ALL_ON;
  return { ...ALL_ON, ...(data as Partial<ShowcaseSwitches>) };
}

/** Darf diese Gruppe ein Schaufenster haben (Feature `schaufenster` der Gruppe, nicht der Person, die schaut)? */
export async function groupShowcaseOn(groupId: string): Promise<boolean | undefined> {
  const { data, error } = await supabase.rpc('gruppen_feature', { p_key: 'schaufenster', p_group_id: groupId });
  return error ? undefined : data === true;
}

/**
 * Feature `schaufenster` (unlock.ts), mit Gruppe für genau diese Gruppe oder diesen Verein.
 * Für alle an (Daria, 2026-11-10).
 */
export function useShowcaseEnabled(groupId?: string): boolean {
  const { mode } = useStore();
  const on = useFeature('schaufenster', groupId);
  return mode === 'live' && on;
}

/**
 * Eigenes Schaufenster mit Visitenkarte anbieten (Daria, 01.12.2026): Die Einführung fragt nach dem öffentlichen Feed
 * mit Visitenkarte. „Nein“ blendet den Eintrag „Schaufenster“ in Dein Konto und in der Seitenleiste aus. Wer schon ein
 * eigenes Schaufenster hat, behält den Eintrag, sonst käme er nicht mehr hin.
 */
export function useShowcaseOffered(): boolean {
  const { mode, currentUserId } = useStore();
  const enabled = useShowcaseEnabled();
  const wanted = useExtrasShown().schaufenster;
  const [own, setOwn] = useState(false);
  useEffect(() => {
    if (mode !== 'live' || !enabled || wanted || !currentUserId) return;
    let active = true;
    myShowcases(currentUserId).then(
      (list) => active && setOwn(list.length > 0),
      () => {},
    );
    return () => {
      active = false;
    };
  }, [mode, enabled, wanted, currentUserId]);
  return enabled && (wanted || own);
}

/**
 * Eigene Schaufenster (Gründer:in oder Team), `null` solange sie laden oder Schaufenster aus sind. `refresh` lädt neu,
 * wenn sich der Wert ändert, z. B. nach dem Bearbeiten eines Schaufensters.
 */
export function useMyShowcases(refresh?: unknown): Showcase[] | null {
  const { mode, currentUserId } = useStore();
  const enabled = useShowcaseEnabled();
  const [list, setList] = useState<Showcase[] | null>(null);
  useEffect(() => {
    if (mode !== 'live' || !enabled || !currentUserId) {
      setList(null);
      return;
    }
    let active = true;
    myShowcases(currentUserId).then(
      (found) => active && setList(found),
      () => {},
    );
    return () => {
      active = false;
    };
  }, [mode, enabled, currentUserId, refresh]);
  return list;
}

/**
 * Zuletzt angesehenes eigenes Schaufenster in dieser Sitzung. Bei mehreren führt „Schaufenster“ in der Seitenleiste
 * dorthin zurück statt immer zum ersten (Daria, 01.12.2026). Ohne Wahl das erste.
 */
let lastOwnShowcase: string | null = null;
export const rememberOwnShowcase = (id: string) => {
  lastOwnShowcase = id;
};
export const currentOwnShowcaseOf = (list: Showcase[] | null): Showcase | undefined => list?.find((s) => s.id === lastOwnShowcase) ?? list?.[0];

export const cardShowcaseOf = (list: Showcase[] | null): Showcase | null => list?.find(hasDigitalCard) ?? null;

/**
 * Gibt es zu diesem Schaufenster eine Digitale Visitenkarte? Nur bei „Für alle sichtbar, auch im Web“, online und
 * eingeschalteter Karte (Funktionen › „Digitale Visitenkarte“, 2026-12-01). Eine Stelle für Pille, Verwaltung,
 * Schnellzugriff und NFC-Sticker.
 */
/**
 * Gibt es die Digitale Visitenkarte des Schaufensters? Bei „Demokratisch“ und „Etwas exklusiver“, nie bei
 * „Konspirativ“ (Regel-Doc S12; Daria, 07.12.2026). Link und QR zeigen dort 2 Std. alles, danach die Karte ohne
 * Ausgeblendetes (Maria, 09.12.2026).
 */
export const cardVisibility = (v: Showcase['visibility']): boolean => v === 'public' || v === 'invite';
export const hasDigitalCard = (s: Showcase): boolean => cardVisibility(s.visibility) && s.switches.online && s.switches.karte !== false;
/**
 * Lässt sich diese Karte weitergeben? Eine Personenkarte hängt nicht am Schalter der Karte des Schaufensters (Regel-Doc
 * O5, 02.12.2026: der Schalter gilt nur für dessen eigene Karte), nur daran, dass ihr Rahmen öffentlich und online ist.
 */
export const cardShareable = (s: Showcase): boolean =>
  s.standalone ? true : s.person ? cardVisibility(s.visibility) && s.switches.online : hasDigitalCard(s);

/** Digitale Visitenkarte an oder aus (nur Gründer:in); false bei einem Fehler */
export async function setShowcaseCard(id: string, on: boolean): Promise<boolean> {
  const { error } = await supabase.from('showcases').update({ card_enabled: on }).eq('id', id);
  return !error;
}

/** „Café Kiezblick“ → „cafe-kiezblick“ */
export function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 34);
  return base.length >= 3 ? base : `${base}-kiez`.replace(/^-/, '');
}

/** `undefined`: keins, `null`: Fehler */
/** Schaufenster der Gruppe, undefined: keins. Ein Fehler der Datenbank wird geworfen, damit sein Grund sichtbar bleibt. */
export async function showcaseOfGroup(groupId: string): Promise<Showcase | undefined> {
  const { data, error } = await supabase.from('showcases').select(COLUMNS).eq('group_id', groupId).maybeSingle();
  if (error) throw error;
  if (!data) return undefined;
  await signShowcaseRows([data as Row]);
  const showcase = toShowcase(data as Row);
  [showcase.switches] = await Promise.all([showcaseSwitches(showcase.id), loadDetails(showcase)]);
  return showcase;
}

/**
 * Adresse, Kontakt-Mail, Punkt auf der Karte und Einladungscode aus showcase_private (nur Team und Mitglieder). Eine
 * Stelle für loadShowcase und myShowcases, damit die Digitale Visitenkarte überall dieselben Angaben zeigt (Daria,
 * 2026-11-23: in der Schaufenster-Übersicht fehlten Adresse und Mail).
 */
async function loadPrivate(showcase: Showcase): Promise<void> {
  const { data: priv } = await supabase.rpc('showcase_private', { p_showcase: showcase.id });
  showcase.address = (priv as Private)?.address ?? undefined;
  showcase.email = (priv as Private)?.email ?? undefined;
  showcase.phone = (priv as Private)?.phone ?? undefined;
  const { lat, lng } = (priv as Private) ?? {};
  showcase.coords = typeof lat === 'number' && typeof lng === 'number' ? { latitude: lat, longitude: lng } : undefined;
  showcase.inviteCode = (priv as Private)?.invite_code ?? '';
  // Nur das Team bekommt die Wahl „Für alle sichtbar, auch im Web“ je Angabe und den Schlüssel (Migration 20261201000700)
  const p = priv as Private;
  showcase.cardReady = Array.isArray(p?.card_only) && Array.isArray(p?.card_only_links);
  showcase.cardOnly = (p?.card_only ?? []).filter((f): f is CardOnlyField => (CARD_ONLY_FIELDS as readonly string[]).includes(f));
  showcase.cardOnlyLinks = p?.card_only_links ?? [];
  showcase.cardKey = cleanCardKey(p?.card_key);
}

type CardFieldsRow = {
  address: string | null;
  lat: number | null;
  lng: number | null;
  email: string | null;
  phone: string | null;
  links: string[] | null;
  website: string | null;
  card_key: string;
};

/**
 * Mit dem Schlüssel der Karte (`?k=`): alle Kontaktangaben, auch die nur für die Karte (showcase_card_fields,
 * Migration 20261201000700). Falscher Schlüssel, Fehler oder ältere Datenbank: Die Karte bleibt, wie sie ist.
 */
export async function addCardFields(showcase: Showcase, key: string | undefined): Promise<Showcase> {
  const k = cleanCardKey(key);
  if (!k) return showcase;
  // Erst öffnen: Alles sieht nur das erste Gerät (Migration 20261209000900), dann mit seiner Kennung lesen
  const { device, state } = await openCardLink(k);
  const { data, error } = await supabase.rpc('showcase_card_fields', withDevice({ p_slug: showcase.slug, p_key: k }, device));
  const r = data as CardFieldsRow | null;
  if (error || !r) return showcase;
  // Mehr als später nur auf dem ersten Gerät in den 2 Std. Ohne Gerätekennung antwortet die Datenbank nur einer
  // Rolle, die ohnehin alles sieht; dann kein Hinweis. Sonst gilt als „später“ die Karte ohne die Angaben nur für sie.
  const later = state === 'alles' ? await supabase.rpc('showcase_card_fields', { p_slug: showcase.slug, p_key: k }) : null;
  const laterFields = later && !later.error && later.data ? (later.data as CardFieldsRow) : null;
  const base = { address: showcase.address, email: showcase.email, phone: showcase.phone, links: showcase.links };
  const cardTemporary = !!later && !later.error && !laterFields && showsMoreThan({ ...r, links: r.links?.length ? r.links : r.website ? [r.website] : [] }, base);
  return {
    ...showcase,
    cardTemporary,
    address: r.address ?? undefined,
    coords: typeof r.lat === 'number' && typeof r.lng === 'number' ? { latitude: r.lat, longitude: r.lng } : undefined,
    email: r.email ?? undefined,
    phone: r.phone ?? undefined,
    links: r.links?.length ? r.links : r.website ? [r.website] : [],
    cardKey: k,
  };
}

/**
 * Adressen der Digitalen Visitenkarte zum Weitergeben (Teilen, Link kopieren, Mail) und für QR-Code und NFC-Sticker
 * (`codeLink`, mit Herkunft „Karte“). Schaufenster: mit dem Link, mit dem man die Karte geöffnet hat (`linkKey`),
 * sonst ohne Schlüssel. Personenkarte: nur der Link zur Digitalen Visitenkarte, den man selbst
 * gerade hat (Maria, 09.12.2026: „ausschließlich per Link“); ohne ihn `null`. Die eigene Karte teilt man
 * mit einem neuen Link aus `createCardShareToken` und `privateCardLinks`.
 */
export function cardLinks(s: Pick<Showcase, 'slug' | 'linkKey' | 'person'>): { link: string; codeLink: string; vcf: string } | null {
  if (s.person) return personCardLinks(s.person);
  const base = `${showcasePublicLink(s.slug)}/visitenkarte`;
  // Andere geben den Link weiter, mit dem sie kamen (Maria Arkadieff, 2026-12-09, Fund 2); ohne ihn die Adresse ohne
  // Schlüssel. Ausgeblendetes zeigt er dem nächsten Gerät nicht (Migration 20261209000900).
  const key = linkKeyOf(s.linkKey);
  return key
    ? privateCardLinks(s, key)
    : {
        link: base,
        codeLink: `${base}?via=karte`,
        vcf: `${showcasePublicLink(s.slug)}/kontakt.vcf`,
      };
}

/** Erstellt eine private 24-Stunden-Freigabe. Alte dauerhafte Kartenschlüssel werden nicht mehr geteilt. */
export async function createCardShareToken(s: Pick<Showcase, 'id' | 'slug' | 'person'>): Promise<string> {
  const { data, error } = await supabase.rpc('create_card_share_link', {
    p_card: s.person?.id ?? null,
    p_showcase: s.person ? null : s.id,
  });
  if (error || typeof (data as { token?: unknown } | null)?.token !== 'string') {
    throw new Error(error?.message ?? 'Der private Kartenlink ließ sich nicht erstellen.');
  }
  const token = cleanCardKey((data as { token: string }).token);
  if (!token || token.length !== 64) throw new Error('Der private Kartenlink ist ungültig.');
  return token;
}

/**
 * Angaben, die die Gründer:in auf ihrer Personenkarte ausgeblendet hat und die deshalb auch im Schaufenster verborgen
 * bleiben (showcase_founder_hidden, Migration 20261209001100). Nur für Mitglieder der Gruppe; sonst, bei einem Fehler
 * oder vor der Migration leer.
 */
export async function loadFounderHidden(id: string): Promise<CardOnlyField[]> {
  const { data, error } = await supabase.rpc('showcase_founder_hidden', { p_showcase: id });
  if (error || !Array.isArray(data)) return [];
  return (data as string[]).filter((f): f is CardOnlyField => (CARD_ONLY_FIELDS as readonly string[]).includes(f));
}

/**
 * Druckbare Visitenkarte (Maria Arkadieff, 2026-12-09, „Wie Dein Teilen-Link“): Der QR-Code bekommt beim Öffnen einen
 * neuen Link wie beim Teilen. Gründer:in: Das erste Gerät sieht 2 Std. ab jetzt alles, das Papier zeigt alles. Übriges
 * Team (Fund 3, Maria: „In Ordnung“): Link ohne Ausgeblendetes (Migration 20261209001100), und das Papier zeigt nur,
 * was dieser Link zeigt. Ohne neuen Link (Karte aus, Fehler): QR-Code ohne Schlüssel, fürs Team Papier ohne
 * Ausgeblendetes.
 */
export async function printableCard(s: Showcase, founder: boolean): Promise<{ showcase: Showcase; qrUrl: string }> {
  const token = await createCardShareToken(s).catch(() => null);
  const qrUrl = token ? privateCardLinks(s, token).codeLink : `${showcasePublicLink(s.slug)}/visitenkarte?via=karte`;
  if (founder) return { showcase: s, qrUrl };
  const fromLink = token ? await supabase.rpc('showcase_card_by_key', { p_slug: s.slug, p_key: token }) : null;
  const r = fromLink && !fromLink.error ? (fromLink.data as CardByKeyRow | null) : null;
  if (r) {
    const links = r.links?.length ? r.links : r.website ? [r.website] : [];
    return { showcase: { ...s, address: r.address ?? undefined, email: r.email ?? undefined, phone: r.phone ?? undefined, links }, qrUrl };
  }
  const hidden = new Set<CardOnlyField>([...s.cardOnly, ...(await loadFounderHidden(s.id))]);
  return {
    showcase: {
      ...s,
      address: hidden.has('address') ? undefined : s.address,
      email: hidden.has('email') ? undefined : s.email,
      phone: hidden.has('phone') ? undefined : s.phone,
      links: s.links.filter((l) => !s.cardOnlyLinks.includes(l)),
    },
    qrUrl,
  };
}

/** URLs mit einem gerade erzeugten privaten Schlüssel (Link zur Digitalen Visitenkarte). */
export function privateCardLinks(s: Pick<Showcase, 'slug' | 'person'>, token: string) {
  if (s.person) {
    const links = personCardLinks({ ...s.person, cardKey: token });
    if (!links) throw new Error('Der private Kartenlink ist ungültig.');
    return links;
  }
  const base = `${showcasePublicLink(s.slug)}/visitenkarte`;
  return {
    link: withCardKey(base, token),
    codeLink: withCardKey(`${base}?via=karte`, token),
    vcf: withCardKey(`${showcasePublicLink(s.slug)}/kontakt.vcf`, token),
  };
}

export async function loadShowcase(id: string, userId: string): Promise<{ showcase: Showcase; access: ShowcaseAccess } | null> {
  const { data, error } = await supabase.from('showcases').select(COLUMNS).eq('id', id).maybeSingle();
  if (error || !data) return null;
  await signShowcaseRows([data as Row]);
  const showcase = toShowcase(data as Row);
  await loadPrivate(showcase);
  showcase.switches = await showcaseSwitches(id);
  await Promise.all([loadDetails(showcase), loadSeo(showcase)]);
  const [member, group, guest, follow, see, post] = await Promise.all([
    supabase.from('group_members').select('role, can_post_showcase').eq('group_id', showcase.groupId).eq('user_id', userId).maybeSingle(),
    supabase.from('groups').select('founder_id').eq('id', showcase.groupId).maybeSingle(),
    supabase.from('showcase_guests').select('status').eq('showcase_id', id).eq('user_id', userId).maybeSingle(),
    supabase.from('showcase_follows').select('showcase_id').eq('showcase_id', id).eq('user_id', userId).maybeSingle(),
    supabase.rpc('can_see_showcase', { p_showcase: id }),
    // Wer posten darf, entscheidet die Datenbank (Stufe „Wer darf posten?“, Migration 20261201000500)
    supabase.rpc('can_post_showcase', { p_showcase: id }),
  ]);
  const m = member.data as { role: string; can_post_showcase: boolean } | null;
  const founder = (group.data as { founder_id: string } | null)?.founder_id === userId;
  // Ältere Bilder liegen womöglich noch im falschen Speicher; nur die Gründer:in darf die Pfade ändern
  if (founder) void syncShowcasePhotos(id, userId).catch((e) => console.warn('Bilder des Schaufensters nicht umgezogen', e));
  // „Auf Anfrage“ (Daria, 2026-12-01): ohne Zugang keine Angaben. Die Datenbank gibt sie dann gar nicht heraus; das
  // hier gilt, solange Migration 20261201000300 fehlt und die App die Spalten noch direkt liest.
  if (see.data !== true) Object.assign(showcase, { services: undefined, links: [], openingHours: undefined, imprint: undefined, terms: undefined, bookingUrl: undefined, paymentLinks: [] });
  return {
    showcase,
    access: {
      founder,
      team: founder || m?.role === 'founder' || (post.error ? !!m?.can_post_showcase : post.data === true),
      canSee: see.data === true,
      following: !!follow.data,
      request: (guest.data as { status: 'requested' | 'accepted' } | null)?.status,
    },
  };
}

/** Legt das Schaufenster an; hängt bei belegtem Kurznamen eine Zahl an */
/** Legt das Schaufenster an; `kiez` trägt gleich den Kiez ein (Formular „Schaufenster anlegen“). */
/**
 * Legt ein Schaufenster an. `forBusiness`: Voreinstellungen für Geschäfte (Maria, 26.12.2026, Anmeldeweg über
 * app.kiezcoins.de/schaufenster): öffentlich (Standard), „Bei Google und anderen Suchmaschinen finden lassen“ an und
 * Adresse, Mail und Telefon sichtbar und nicht verschwommen (26.12.2026, Migration 20261227000100). Sonst bleiben Suchmaschinen aus und die drei ausgeblendet (Migration 20261208000100).
 * Google nimmt die Seite trotzdem erst nach 30 Tagen öffentlich auf.
 */
export async function createShowcase(groupId: string, name: string, kiez?: string, opts: { forBusiness?: boolean } = {}): Promise<string> {
  // Namen ohne lateinische Buchstaben (z. B. Arabisch, Kyrillisch) ergeben nur „kiez“; dann gleich mit Zufallsteil.
  // Der letzte Versuch bekommt immer einen Zufallsteil, damit ein belegter Name nicht zum Abbruch führt.
  const latin = /[a-z0-9]/i.test(name.normalize('NFKD').replace(/[\u0300-\u036f]/g, ''));
  const base = latin ? slugify(name) : 'schaufenster';
  const random = () => Math.random().toString(36).slice(2, 7);
  for (let i = 0; i < 5; i++) {
    const slug = !latin || i === 4 ? `${base.slice(0, 30)}-${random()}` : i ? `${base.slice(0, 36)}-${i + 1}` : base;
    const { data, error } = await supabase.rpc('create_showcase', { p_group_id: groupId, p_name: name, p_slug: slug });
    if (!error && data) {
      const id = data as string;
      if (kiez) {
        const { error: kiezError } = await supabase.from('showcases').update({ kiez }).eq('id', id);
        // Das Schaufenster steht trotzdem; den Kiez kann die Person beim Bearbeiten nachtragen
        if (kiezError) console.warn('Kiez nicht gespeichert', kiezError.message);
      }
      if (opts.forBusiness) {
        const { error: presetError } = await supabase.from('showcases').update({ search_listing: true, card_only: [] }).eq('id', id);
        // Das Schaufenster steht trotzdem; beides lässt sich unter „Funktionen“ und beim Bearbeiten einschalten
        if (presetError) console.warn('Voreinstellungen für Geschäfte nicht gespeichert', presetError.message);
        // Eigene Abfrage: Fehlt die Spalte noch (Migration 20261227000100), bleiben die übrigen Voreinstellungen stehen
        if (!(await setContactVeiled(id, false))) console.warn('Verschwommen-Schalter für Geschäfte nicht gespeichert');
      }
      return id;
    }
    // Belegt, reserviert oder früher vergeben (Migration 20261111000200): nächster Versuch
    if (error && !/slug|duplicate|unique|vergeben|reserviert/i.test(error.message)) throw new Error(error.message);
  }
  throw new Error('Kein freier Kurzname gefunden.');
}

export type ShowcaseInput = {
  name: string;
  about?: string;
  services?: string;
  servicesCollapsed: boolean;
  bgColor?: string;
  kiez?: string;
  address?: string;
  /** Punkt der Adresse; null löscht ihn, ohne Angabe bleibt er (Karte auf der öffentlichen Seite, 2026-11-18) */
  coords?: Coords | null;
  email?: string;
  phone?: string;
  links: string[];
  openingHours?: string;
  imprint?: string;
  /** Nur mitschicken, wenn geladen (Showcase.termsReady) */
  terms?: string;
  /** Eigener Kurzname für kiezcoins.de/s/<kurzname>; nur mitschicken, wenn er sich ändert */
  slug?: string;
  /** Nur mitschicken, wenn geladen (Showcase.bookingReady) */
  bookingUrl?: string;
  /** Nur mitschicken, wenn geladen (Showcase.paymentReady); leere Zeilen fallen weg */
  paymentLinks?: PaymentLink[];
  /** Nur mitschicken, wenn geladen (Showcase.seoReady) */
  seoTitle?: string;
  seoDescription?: string;
  /** Ohne Angabe bleibt die Sichtbarkeit, wie sie ist */
  visibility?: Visibility;
  /** Neues Bild (lokal), unverändert, oder `null` zum Entfernen (Logo wie das Profilbild, Daria, 01.12.2026) */
  logo?: ImageSource | null;
  cover?: ImageSource;
  /** Nur mitschicken, wenn geladen (Showcase.cardReady) */
  cardOnly?: CardOnlyField[];
  cardOnlyLinks?: string[];
};

const isLocal = (img?: ImageSource) =>
  !!img && typeof img === 'object' && 'uri' in img && typeof img.uri === 'string' && !img.uri.startsWith('http');

export const MAX_LINKS = 10;

/** „#RRGGBB“ */
export const HEX = /^#[0-9A-Fa-f]{6}$/;
/**
 * Vorschläge für den Hintergrund der öffentlichen Seite (Daria, 2026-11-10: Palette und eigene Farbe), aus den Farben
 * der Website (website/seite.css) und der App (theme/tokens.ts). Die Seite wählt die Textfarbe selbst.
 */
/**
 * Schrift- und Kartenfarben auf einem Hintergrund, wie auf der öffentlichen Seite (api/s.mjs, farbe()):
 * ab einer relativen Helligkeit von 0,35 dunkle Schrift, sonst helle.
 */
export function readableOn(hex: string): { text: string; muted: string; surface: string; dark: boolean } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const light = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) > 0.35;
  return light
    ? { text: '#26233A', muted: '#4A465E', surface: '#FFFFFF', dark: false }
    : { text: '#F0F0F0', muted: '#C8C8D0', surface: 'rgba(255,255,255,0.08)', dark: true };
}

export const BG_PALETTE: { hex: string; name: string }[] = [
  { hex: '#DCE1FF', name: 'Lila hell' },
  { hex: '#F4F7E2', name: 'Gelbgrün hell' },
  { hex: '#DDF8E3', name: 'Mint' },
  { hex: '#FFE6D6', name: 'Pfirsich' },
  { hex: '#FFE3F4', name: 'Rosa' },
  { hex: '#E4F1FF', name: 'Himmelblau' },
  { hex: '#FFFFFF', name: 'Weiß' },
  { hex: '#5260E0', name: 'Lila' },
  { hex: '#26233A', name: 'Nacht' },
  { hex: '#1F2123', name: 'Kiez dunkel' },
];
/** Wie die Datenbank (showcases_booking_url_check): https://, höchstens 300 Zeichen */
export const BOOKING_PATTERN = /^https:\/\/\S+\.\S+$/i;
/** Wie die Datenbank (showcases_email_check): name@domain.tld, höchstens 254 Zeichen */
export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const EMAIL_MAX = 254;
/** „https://www.kiezblick.de/“ → „kiezblick.de“, „https://instagram.com/kiezblick“ → „instagram.com/kiezblick“ */
export const shortLink = (url: string) => url.replace(/^https:\/\/(www\.)?/i, '').replace(/\/$/, '');

export async function updateShowcase(id: string, userId: string, input: ShowcaseInput): Promise<void> {
  const nullIfEmpty = (s?: string) => (s && s.trim() ? s.trim() : null);
  const fields: Record<string, unknown> = {
    name: input.name.trim(),
    about: nullIfEmpty(input.about),
    services: nullIfEmpty(input.services),
    services_collapsed: input.servicesCollapsed,
    bg_color: input.bgColor && HEX.test(input.bgColor) ? input.bgColor.toUpperCase() : null,
    kiez: nullIfEmpty(input.kiez),
    address: nullIfEmpty(input.address),
    email: nullIfEmpty(input.email),
    phone: nullIfEmpty(input.phone),
    links: input.links.map((l) => l.trim()).filter(Boolean).slice(0, MAX_LINKS),
    // Die alte Spalte bleibt der erste Link
    website: input.links.map((l) => l.trim()).find(Boolean) ?? null,
    opening_hours: nullIfEmpty(input.openingHours),
    imprint: nullIfEmpty(input.imprint),
  };
  // Sichtbarkeit nur, wenn mitgeschickt; der Schalter auf der Seite „Schaufenster“ speichert sie selbst (2026-11-23)
  if (input.visibility !== undefined) fields.visibility = input.visibility;
  if (input.terms !== undefined) fields.terms = nullIfEmpty(input.terms);
  if (input.bookingUrl !== undefined) fields.booking_url = nullIfEmpty(input.bookingUrl);
  if (input.paymentLinks !== undefined) fields.payment_links = cleanPaymentLinks(input.paymentLinks);
  if (input.coords !== undefined) {
    fields.lat = input.coords?.latitude ?? null;
    fields.lng = input.coords?.longitude ?? null;
  }
  // Nur auf der Visitenkarte (Migration 20261201000700): nur mitschicken, wenn geladen (Showcase.cardReady)
  if (input.cardOnly !== undefined) fields.card_only = input.cardOnly;
  if (input.cardOnlyLinks !== undefined) fields.card_only_links = input.cardOnlyLinks.slice(0, MAX_LINKS);
  if (input.slug !== undefined) fields.slug = input.slug.trim().toLowerCase();
  if (input.seoTitle !== undefined) fields.seo_title = nullIfEmpty(input.seoTitle);
  if (input.seoDescription !== undefined) fields.seo_description = nullIfEmpty(input.seoDescription);
  // Gleich in den Speicher, den die Stufe verlangt (isPrivateShowcasePhoto, Daria, 09.12.2026)
  const level = isLocal(input.logo ?? undefined) || isLocal(input.cover) ? (input.visibility ?? (await showcaseVisibilityOf(id))) : 'hidden';
  if (input.logo === null) fields.logo_path = null;
  else if (isLocal(input.logo)) fields.logo_path = await uploadPhoto(userId, input.logo!, isPrivateShowcasePhoto(level, 'logo'));
  if (isLocal(input.cover)) fields.cover_path = await uploadPhoto(userId, input.cover!, isPrivateShowcasePhoto(level, 'cover'));
  const { error } = await supabase.from('showcases').update(fields).eq('id', id);
  if (error) throw new Error(slugError(error) ?? error.message);
}

/**
 * Nur die Schalter „Sichtbar für … Follower des Schaufensters“ (card_only) speichern, sonst nichts. Für Deine Digitale
 * Visitenkarte: Dort steht der Schalter unter Mail oder Telefon, wenn das Ausblenden auch im Schaufenster wirkt (Maria
 * Arkadieff, 2026-12-09, „Schalter sind dort bedienbar, wo sie wirken“).
 */
export async function setShowcaseCardOnly(id: string, cardOnly: CardOnlyField[]): Promise<void> {
  const { error } = await supabase.from('showcases').update({ card_only: cardOnly }).eq('id', id);
  if (error) throw new Error(error.message);
}

// ---------- Eigene Adresse (Daria, 2026-11-11, Migration 20261111000200) ----------

/** Wie in der Datenbank: a–z, 0–9 und Bindestrich, 3 bis 40 Zeichen, beginnt mit Buchstabe oder Zahl */
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{2,39}$/;
export const SLUG_MAX = 40;
/** Länge für Suchmaschinen: Titel bis 70, Beschreibung bis 200 Zeichen (Datenbank); sichtbar sind meist 60 und 155 */
export const SEO_TITLE_MAX = 70;
export const SEO_DESCRIPTION_MAX = 200;

export type SlugStatus = 'frei' | 'eigen' | 'vergeben' | 'reserviert' | 'ungueltig';

/** Beim Tippen: Ist der Name frei? `undefined` ohne Verbindung oder bei einem Fehler */
export async function slugStatus(slug: string, showcaseId: string): Promise<SlugStatus | undefined> {
  if (!SLUG_PATTERN.test(slug.trim().toLowerCase())) return 'ungueltig';
  const { data, error } = await supabase.rpc('showcase_slug_status', { p_slug: slug, p_showcase: showcaseId });
  return error ? undefined : (data as SlugStatus);
}

/** Lesbare Meldung zu Fehlern beim Ändern des Kurznamens (Hinweise aus dem Trigger showcase_slug_change) */
function slugError(error: { message: string; hint?: string | null; code?: string }): string | undefined {
  if (error.hint === 'slug_reserved') return t('Diese Adresse ist reserviert. Bitte wähle eine andere.');
  if (error.hint === 'slug_taken' || (error.code === '23505' && /slug/i.test(error.message)))
    return t('Diese Adresse ist schon vergeben. Bitte wähle eine andere.');
  if (error.hint === 'slug_too_often') return t('Du hast die Adresse gerade erst geändert. Versuche es in 10 Minuten noch einmal.');
  if (/showcases_slug_check/i.test(error.message)) return t('Die Adresse hat 3 bis 40 Zeichen: Kleinbuchstaben, Zahlen und Bindestriche.');
  return undefined;
}

/**
 * Meldet Suchmaschinen wie Bing, dass sich ein öffentliches Schaufenster geändert hat (IndexNow, api/indexnow.mjs).
 * Google liest weiter die Sitemap. Fehler sind egal, die Sitemap holt es später nach.
 */
export function notifySearchEngines(slug: string): void {
  fetch(`https://kiezcoins.de/api/indexnow?slug=${encodeURIComponent(slug)}`, { method: 'POST' }).catch(() => {});
}

export async function deleteShowcase(id: string): Promise<boolean> {
  const { error } = await supabase.from('showcases').delete().eq('id', id);
  return !error;
}

/** Mitglieder, die posten dürfen (für die Gründer:in) */
export async function showcasePosters(groupId: string): Promise<Record<string, boolean>> {
  const { data } = await supabase.from('group_members').select('user_id, role, can_post_showcase').eq('group_id', groupId);
  return Object.fromEntries(
    ((data ?? []) as { user_id: string; role: string; can_post_showcase: boolean }[]).map((m) => [m.user_id, m.role === 'founder' || m.can_post_showcase]),
  );
}
/**
 * „Wer darf posten?“ in drei Stufen (Daria, 2026-12-01, Migration 20261201000500): nur die Gründer:in, das Team
 * (Schalter je Mitglied) oder alle in der Gruppe. Gäste und Folgende posten nie.
 */
export type ShowcasePosters = 'founder' | 'team' | 'group';

/** `undefined`, wenn nichts zurückkommt; dann bleibt es bei den Schaltern je Mitglied */
export async function loadShowcasePosters(id: string): Promise<ShowcasePosters | undefined> {
  const { data, error } = await supabase.from('showcases').select('posters').eq('id', id).maybeSingle();
  if (error || !data) return undefined;
  return (data as { posters: ShowcasePosters }).posters;
}

export async function setShowcasePosters(id: string, posters: ShowcasePosters): Promise<boolean> {
  const { error } = await supabase.rpc('set_showcase_posters', { p_showcase: id, p_posters: posters });
  return !error;
}

export async function setShowcasePoster(groupId: string, userId: string, allow: boolean): Promise<boolean> {
  const { error } = await supabase.rpc('set_showcase_poster', { p_group_id: groupId, p_user_id: userId, p_allow: allow });
  return !error;
}

// ---------- Einträge ----------

export async function loadEntries(showcaseId: string, userId: string, all = false): Promise<ShowcaseEntry[]> {
  const max = all ? ALL_ENTRIES : VISIBLE_ENTRIES;
  const [posts, events] = await Promise.all([
    supabase
      .from('challenges')
      .select('id, title, body, type, image_path, created_at, status')
      .eq('showcase_id', showcaseId)
      .neq('status', 'draft')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(max),
    supabase
      .from('showcase_events')
      .select('*')
      .eq('showcase_id', showcaseId)
      .order('created_at', { ascending: false })
      .limit(max),
  ]);
  const eventRows = (events.data ?? []) as {
    id: string;
    title: string;
    body: string | null;
    image_path: string | null;
    starts_at: string;
    ends_at: string | null;
    location: string | null;
    cancelled_at: string | null;
    created_at: string;
    likes?: number;
  }[];
  const postRows = (posts.data ?? []) as { id: string; title: string; body: string; type: string; image_path: string | null; created_at: string }[];
  const [{ data: saves }] = await Promise.all([
    eventRows.length
      ? supabase.from('event_saves').select('event_id').eq('user_id', userId).in('event_id', eventRows.map((e) => e.id))
      : Promise.resolve({ data: [] }),
    signPhotos([...postRows.map((p) => p.image_path), ...eventRows.map((e) => e.image_path)]),
  ]);
  const saved = new Set(((saves ?? []) as { event_id: string }[]).map((s) => s.event_id));
  const entries: ShowcaseEntry[] = [
    ...postRows.map(
      (p): ShowcaseEntry => ({
        kind: 'post',
        post: { id: p.id, title: p.title, body: p.body, type: p.type, image: photoUrl(p.image_path), createdAt: p.created_at },
      }),
    ),
    ...eventRows.map(
      (e): ShowcaseEntry => ({
        kind: 'event',
        event: {
          id: e.id,
          title: e.title,
          body: e.body ?? undefined,
          image: photoUrl(e.image_path),
          startsAt: e.starts_at,
          endsAt: e.ends_at ?? undefined,
          location: e.location ?? undefined,
          cancelled: !!e.cancelled_at,
          createdAt: e.created_at,
          saved: saved.has(e.id),
          likes: e.likes ?? 0,
        },
      }),
    ),
  ];
  const at = (x: ShowcaseEntry) => (x.kind === 'post' ? x.post.createdAt : x.event.createdAt);
  return entries.sort((a, b) => at(b).localeCompare(at(a))).slice(0, max);
}

export type EventInput = { title: string; body?: string; image?: ImageSource; startsAt: Date; endsAt?: Date; location?: string };

/** Legt den Termin an und gibt seine Kennung zurück (fürs Weiterposten, 2026-11-18) */
export async function createEvent(showcaseId: string, userId: string, input: EventInput): Promise<string> {
  const image_path = isLocal(input.image)
    ? await uploadPhoto(userId, input.image!, isPrivateShowcasePhoto(await showcaseVisibilityOf(showcaseId), 'event'))
    : null;
  const { data, error } = await supabase.from('showcase_events').insert({
    showcase_id: showcaseId,
    title: input.title.trim(),
    body: input.body?.trim() || null,
    image_path,
    starts_at: input.startsAt.toISOString(),
    ends_at: input.endsAt ? input.endsAt.toISOString() : null,
    location: input.location?.trim() || null,
  }).select('id').single();
  if (error || !data) throw new Error(error?.message ?? 'Termin nicht gespeichert');
  return (data as { id: string }).id;
}

/** Termin zum Ändern laden (Daria, 01.12.2026) */
export async function loadEvent(id: string): Promise<{ showcaseId: string; title: string; body?: string; image?: ImageSource; startsAt: string; endsAt?: string; location?: string } | null> {
  const { data } = await supabase.from('showcase_events').select('showcase_id, title, body, image_path, starts_at, ends_at, location').eq('id', id).maybeSingle();
  if (!data) return null;
  const e = data as { showcase_id: string; title: string; body: string | null; image_path: string | null; starts_at: string; ends_at: string | null; location: string | null };
  await signPhotos([e.image_path]);
  return {
    showcaseId: e.showcase_id,
    title: e.title,
    body: e.body ?? undefined,
    image: photoUrl(e.image_path),
    startsAt: e.starts_at,
    endsAt: e.ends_at ?? undefined,
    location: e.location ?? undefined,
  };
}

/** Termin ändern. Ein neues Bild wird hochgeladen, sonst bleibt das alte. */
export async function updateEvent(id: string, userId: string, input: EventInput): Promise<void> {
  const patch: Record<string, string | null> = {
    title: input.title.trim(),
    body: input.body?.trim() || null,
    starts_at: input.startsAt.toISOString(),
    ends_at: input.endsAt ? input.endsAt.toISOString() : null,
    location: input.location?.trim() || null,
  };
  if (isLocal(input.image)) {
    const { data } = await supabase.from('showcase_events').select('showcase_id').eq('id', id).maybeSingle();
    const level = data ? await showcaseVisibilityOf((data as { showcase_id: string }).showcase_id) : 'hidden';
    patch.image_path = await uploadPhoto(userId, input.image!, isPrivateShowcasePhoto(level, 'event'));
  }
  const { error } = await supabase.from('showcase_events').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}

/** Termin ganz entfernen; gespeicherte Kopien in Routine verschwinden mit ihm (Daria, 01.12.2026) */
export async function deleteEvent(id: string): Promise<boolean> {
  const { error } = await supabase.from('showcase_events').delete().eq('id', id);
  return !error;
}

export async function cancelEvent(id: string): Promise<boolean> {
  const { error } = await supabase.from('showcase_events').update({ cancelled_at: new Date().toISOString() }).eq('id', id);
  return !error;
}

export async function saveEvent(id: string, save: boolean): Promise<boolean> {
  const { error } = save
    ? await supabase.from('event_saves').insert({ event_id: id })
    : await supabase.from('event_saves').delete().eq('event_id', id);
  return !error;
}

/** Herz für einen Termin setzen oder zurücknehmen; liefert die neue Zahl oder `null` */
export async function likeEvent(id: string, on: boolean): Promise<number | null> {
  const { data, error } = await supabase.rpc('like_event', { p_event_id: id, p_on: on });
  return error || typeof data !== 'number' ? null : data;
}

/** Welche Termine dieses Gerät geliked hat; die Datenbank speichert das nicht (einfacher Zähler) */
const LIKES_KEY = 'event-likes';
export async function likedEvents(): Promise<Set<string>> {
  try {
    return new Set(JSON.parse((await AsyncStorage.getItem(LIKES_KEY)) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}
export async function rememberLike(id: string, on: boolean): Promise<void> {
  const set = await likedEvents();
  if (on) set.add(id);
  else set.delete(id);
  await AsyncStorage.setItem(LIKES_KEY, JSON.stringify([...set])).catch(() => {});
}

export async function eventSaveCount(id: string): Promise<number | null> {
  const { data, error } = await supabase.rpc('event_save_count', { p_event_id: id });
  return error || data === null ? null : (data as number);
}

/** Gespeicherte Termine ab heute, für Routine (Änderungen und Absagen des Teams kommen so automatisch an) */
export async function savedEvents(userId: string): Promise<(ShowcaseEvent & { showcase: string; showcaseId: string })[]> {
  const { data, error } = await supabase
    .from('event_saves')
    .select('event:showcase_events(*, showcase:showcases(name))')
    .eq('user_id', userId);
  if (error || !data) return [];
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  await signPhotos((data as unknown as { event: Record<string, unknown> | null }[]).map((r) => r.event?.image_path as string | null));
  return (data as unknown as { event: Record<string, unknown> | null }[])
    .map((r) => r.event)
    .filter((e): e is Record<string, unknown> => !!e && new Date(e.starts_at as string) >= since)
    .map((e) => ({
      id: e.id as string,
      title: e.title as string,
      body: (e.body as string | null) ?? undefined,
      image: photoUrl(e.image_path as string | null),
      startsAt: e.starts_at as string,
      endsAt: (e.ends_at as string | null) ?? undefined,
      location: (e.location as string | null) ?? undefined,
      cancelled: !!e.cancelled_at,
      createdAt: e.created_at as string,
      saved: true,
      likes: (e.likes as number | undefined) ?? 0,
      showcase: ((e.showcase as { name: string } | null)?.name ?? '') as string,
      showcaseId: e.showcase_id as string,
    }))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

// ---------- Folgen, Einladung ----------

/** Öffentliche Seite ohne Anmeldung, nur bei Sichtbarkeit „Alle“ (api/s.mjs) */
export const showcasePublicLink = (slug: string) => `https://kiezcoins.de/s/${slug}`;

/** Kurzname eines öffentlichen, online gestellten Schaufensters, auch ohne Anmeldung (Migration 20261124000200) */
export async function publicSlugOf(id: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('public_showcase_slug_of', { p_showcase: id });
  return error || typeof data !== 'string' ? null : data;
}

export const showcaseInviteLink = (code: string) => `${WEB_APP_URL}/schaufenster/beitreten?code=${encodeURIComponent(code)}`;

export async function follow(showcaseId: string, on: boolean): Promise<boolean> {
  const { error } = on
    ? await supabase.from('showcase_follows').insert({ showcase_id: showcaseId })
    : await supabase.from('showcase_follows').delete().eq('showcase_id', showcaseId);
  return !error;
}

export async function requestAccess(showcaseId: string): Promise<boolean> {
  const { error } = await supabase.from('showcase_guests').insert({ showcase_id: showcaseId });
  return !error;
}

export async function joinShowcase(code: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_showcase', { p_code: code });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function openRequests(showcaseId: string): Promise<{ userId: string; handle: string }[]> {
  const { data } = await supabase.from('showcase_guests').select('user_id').eq('showcase_id', showcaseId).eq('status', 'requested');
  const ids = ((data ?? []) as { user_id: string }[]).map((r) => r.user_id);
  if (!ids.length) return [];
  const { data: profiles } = await supabase.from('profiles').select('id, handle').in('id', ids);
  const handles = new Map(((profiles ?? []) as { id: string; handle: string | null }[]).map((p) => [p.id, p.handle ?? '']));
  return ids.map((id) => ({ userId: id, handle: handles.get(id) || 'Neue Crew' }));
}

export async function answerRequest(showcaseId: string, userId: string, accept: boolean): Promise<boolean> {
  const { error } = await supabase.rpc('answer_showcase_request', { p_showcase_id: showcaseId, p_user_id: userId, p_accept: accept });
  return !error;
}

// ---------- Posten im Schaufenster ----------

/**
 * „Post erstellen“ im Schaufenster öffnet das Erstellen-Blatt über dem Feed. Der nächste Post, der dort entsteht,
 * kommt ins Schaufenster (attach_showcase_post). Schließt das Blatt ohne Post, verfällt der Auftrag.
 */
/**
 * `inGroup`: „Auch in unserer Gruppe ‹Name› posten“ (Daria, 02.12.2026, Regel-Doc S10, Migration 20261202000500). Nur
 * dann steht der Post auch im Feed der Gruppe; der Schalter startet aus.
 */
let pendingShowcase: { id: string; name: string; groupId?: string; inGroup?: boolean } | null = null;
export const setShowcasePost = (s: { id: string; name: string; groupId?: string }) => {
  pendingShowcase = { ...s, inGroup: false };
};
export const setShowcasePostInGroup = (on: boolean) => {
  if (pendingShowcase) pendingShowcase = { ...pendingShowcase, inGroup: on };
};
export const peekShowcasePost = () => pendingShowcase;
export const clearShowcasePost = () => {
  pendingShowcase = null;
};
/**
 * Nur noch für Vorher/Nachher: Der Entwurf entsteht per RPC und ist bis zum Posten unsichtbar. Scheitert das Zuordnen,
 * gibt es einen Fehler statt eines stillen öffentlichen Posts (Daria, 2026-12-01). Normale Posts bekommen das
 * Schaufenster schon beim Anlegen (NewChallenge.showcaseId).
 */
export async function attachShowcasePost(challengeId: string): Promise<void> {
  const target = pendingShowcase;
  pendingShowcase = null;
  if (!target) return;
  const { error } = await supabase.rpc('attach_showcase_post', { p_challenge_id: challengeId, p_showcase_id: target.id });
  if (error) throw error;
}

/** „Do, 12.11. um 19:00“, „Heute von 19:00 bis 22:00“ (mehrtägig: „… bis Fr, 13.11. 02:00“) */
export function eventWhen(e: Pick<ShowcaseEvent, 'startsAt' | 'endsAt'>, now = new Date()): string {
  const start = new Date(e.startsAt);
  const day = dayName(localDate(start), now);
  const from = eventTime(e.startsAt);
  if (!e.endsAt) return t('{day} um {from}', { day, from });
  const end = new Date(e.endsAt);
  const until = eventTime(e.endsAt);
  if (localDate(end) === localDate(start)) return t('{day} von {from} bis {until}', { day, from, until });
  return t('{day} {from} bis {endDay} {until}', { day, from, endDay: dayName(localDate(end), now), until });
}

/** Für „In meinen Kalender“ */
export const asSingleEvent = (e: ShowcaseEvent, showcase?: string): SingleEvent => ({
  id: e.id,
  title: e.title,
  start: new Date(e.startsAt),
  end: e.endsAt ? new Date(e.endsAt) : undefined,
  location: e.location,
  notes: [showcase, e.body].filter(Boolean).join('\n\n') || undefined,
});

// ---------- Schaufenster ohne die Social App (kiezcoins.de/schaufenster, Daria, 2026-11-10) ----------

/** Schaufenster, die die Person pflegt: Gruppen, in denen sie Gründer:in ist oder posten darf */
export async function myShowcases(userId: string): Promise<Showcase[]> {
  const { data: members } = await supabase.from('group_members').select('group_id, role, can_post_showcase').eq('user_id', userId);
  const ids = ((members ?? []) as { group_id: string; role: string; can_post_showcase: boolean }[])
    .filter((m) => m.role === 'founder' || m.can_post_showcase)
    .map((m) => m.group_id);
  if (!ids.length) return [];
  const { data } = await supabase.from('showcases').select(COLUMNS).in('group_id', ids).order('created_at');
  const founded = new Set(((members ?? []) as { group_id: string; role: string }[]).filter((m) => m.role === 'founder').map((m) => m.group_id));
  await signShowcaseRows((data ?? []) as unknown as Row[]);
  const list = ((data ?? []) as unknown as Row[]).map((r) => ({ ...toShowcase(r), founder: founded.has(r.group_id) }));
  await Promise.all(list.flatMap((s) => [loadPrivate(s), loadDetails(s), showcaseSwitches(s.id).then((sw) => (s.switches = sw))]));
  return list;
}

/**
 * Deckname für Konten, die nur ein Schaufenster pflegen: der Name des Schaufensters, bei Bedarf mit Kiez oder Zahl.
 * So steht bei Posts im Feed der Name des Ladens. Ein vorhandener Deckname bleibt.
 */
export async function handleFromShowcase(userId: string, name: string, kiez?: string): Promise<string | null> {
  const { data } = await supabase.from('profiles').select('handle').eq('id', userId).maybeSingle();
  const current = (data as { handle: string | null } | null)?.handle;
  if (current?.trim()) return current;
  const base = name.trim().slice(0, 30);
  const tries = [base, kiez ? `${base} ${kiez}`.slice(0, 30) : null, `${base.slice(0, 27)} 2`, `${base.slice(0, 27)} 3`].filter(Boolean) as string[];
  for (const handle of tries) {
    const { error } = await supabase.from('profiles').update({ handle }).eq('id', userId);
    if (!error) return handle;
  }
  return null;
}

/** Treffer der Schaufenster-Suche im Feed (Daria, 2026-11-13) */
export type ShowcaseHit = { id: string; name: string; slug: string; logo?: ImageSource; kiez?: string; about?: string; coords?: { latitude: number; longitude: number } };

type HitRow = { id: string; name: string; slug: string; logo_path: string | null; kiez: string | null; about: string | null; lat?: number | null; lng?: number | null };

const toHit = (r: HitRow): ShowcaseHit => ({
  id: r.id,
  name: r.name,
  slug: r.slug,
  logo: photoUrl(r.logo_path),
  kiez: r.kiez ?? undefined,
  about: r.about ?? undefined,
  coords: r.lat != null && r.lng != null ? { latitude: r.lat, longitude: r.lng } : undefined,
});

/** Ab so vielen Zeichen sucht der Feed */
export const SEARCH_MIN = 2;

/**
 * Schaufenster finden (Daria, 2026-11-13): Name, Kiez und „Über uns“, nur online. Seit 2026-12-01 auch „auf Anfrage“
 * (Migration 20261201000300), dann ohne Punkt auf der Karte.
 */
export async function searchShowcases(query: string): Promise<ShowcaseHit[]> {
  const q = query.trim();
  if (q.length < SEARCH_MIN) return [];
  const { data, error } = await supabase.rpc('schaufenster_suche', { p_query: q, p_limit: 50 });
  if (error) throw error;
  await signPhotos(((data ?? []) as HitRow[]).map((r) => r.logo_path));
  return ((data ?? []) as HitRow[]).map(toHit);
}

export type CardMailResult = 'ok' | 'email' | 'name' | 'limit' | 'rate_limit' | 'not_found' | 'off' | 'error';

/**
 * Visitenkarte per Mail aus der App (Daria, 2026-11-17: „auch hier schon … per Mail zeigen“). Dieselbe Edge Function
 * wie auf der öffentlichen Seite (`visitenkarte-mail`, #408): Mail mit Karte, QR-Code und Link
 * zur Seite, dort geht das Anfreunden. Nur für Schaufenster, die öffentlich und online sind.
 */
export async function sendCardMail(
  slug: string,
  to: string,
  from?: string,
  /** Nur fürs Team: Name der Person (Anrede) und Ort der Begegnung; die Funktion prüft, ob man zum Team gehört */
  meeting?: { name?: string; place?: string; message?: string },
  /** „An mich per Mail senden“: Die Person sendet sich die Karte selbst (Daria, 2026-11-24) */
  self?: boolean,
  /** Schlüssel der Karte (Migration 20261201000700): Dann stehen in der Mail auch die Angaben nur für die Karte */
  key?: string,
): Promise<CardMailResult> {
  try {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>('visitenkarte-mail', {
      body: { slug, to: to.trim(), from: from?.trim() || undefined, an: meeting?.name?.trim() || undefined, ort: meeting?.place?.trim() || undefined, nachricht: meeting?.message?.trim() || undefined, selbst: self || undefined, k: cleanCardKey(key) },
    });
    if (data?.ok) {
      await noteCardMail(slug, to);
      return 'ok';
    }
    // Bei 4xx steckt die Antwort im Fehler (FunctionsHttpError.context)
    const body = data ?? (await (error as { context?: Response } | null)?.context?.json?.().catch(() => null));
    if (merkeGrenze(body)) return 'rate_limit';
    const code = body?.error;
    return code === 'email' || code === 'name' || code === 'limit' || code === 'not_found' || code === 'off' ? code : 'error';
  } catch {
    return 'error';
  }
}

export type PersonMailResult = 'ok' | 'copy_failed' | 'email' | 'auth' | 'limit' | 'rate_limit' | 'not_found' | 'off' | 'error';

/**
 * Eigene Visitenkarte per Mail (Daria, 2026-12-03: „mit einer kurzen Nachricht, wo man sich getroffen hat, und Kopie an
 * meine Email als Erinnerung“). Dieselbe Edge Function mit `art: 'person'`; sie prüft, dass die Karte der angemeldeten
 * Person gehört. `copy`: dieselbe Karte mit Empfänger:in, Datum und Ort an die Adresse des eigenen Kontos.
 */
export async function sendPersonCardMail(
  cardKey: string,
  to: string,
  meeting: { name?: string; place?: string; message?: string },
  copy: boolean,
): Promise<PersonMailResult> {
  try {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; kopie?: boolean; error?: string }>('visitenkarte-mail', {
      body: { art: 'person', k: cardKey, to: to.trim(), an: meeting.name?.trim() || undefined, ort: meeting.place?.trim() || undefined, nachricht: meeting.message?.trim() || undefined, kopie: copy || undefined },
    });
    if (data?.ok) return data.kopie === false ? 'copy_failed' : 'ok';
    const body = data ?? (await (error as { context?: Response } | null)?.context?.json?.().catch(() => null));
    if (merkeGrenze(body)) return 'rate_limit';
    const code = body?.error;
    return code === 'email' || code === 'auth' || code === 'limit' || code === 'not_found' || code === 'off' ? code : 'error';
  } catch {
    return 'error';
  }
}

/**
 * Sprechende Adressen (Daria, 01.12.2026): In der App steht ein Schaufenster unter `/schaufenster/<kurzname>`, wie
 * öffentlich unter kiezcoins.de/s/<kurzname>. Die Id geht weiter, auch für alte Links; die Seiten rechnen intern mit ihr.
 */
const SHOWCASE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isShowcaseId = (value: string) => SHOWCASE_ID.test(value);
const refs = new Map<string, { id: string; slug: string }>();

/** Id und Kurzname zu einem Teil der Adresse, schon bekannt oder `undefined` */
export const knownShowcaseRef = (idOrSlug: string) => refs.get(idOrSlug.toLowerCase());

/** Id und Kurzname zu einem Teil der Adresse; `null`, wenn es das Schaufenster nicht gibt oder man es nicht lesen darf */
export async function showcaseRef(idOrSlug: string): Promise<{ id: string; slug: string } | null> {
  const key = idOrSlug.toLowerCase();
  const known = refs.get(key);
  if (known) return known;
  const query = supabase.from('showcases').select('id, slug');
  const { data, error } = await (isShowcaseId(key) ? query.eq('id', key) : query.eq('slug', key)).maybeSingle();
  if (error || !data) return null;
  const ref = data as { id: string; slug: string };
  refs.set(ref.id, ref);
  refs.set(ref.slug.toLowerCase(), ref);
  return ref;
}
