import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '../lib/supabase';
import { ACCOUNT_MAX_BYTES, accountPart, changedKeysOf, combine } from './featuresAccount';
import { useStore } from './store';
import type { ChallengeType } from './types';

/**
 * Challenge-Typen an- und abschalten. Ein abgeschalteter Typ lässt sich nicht erstellen; sein Reiter ist
 * gedimmt und zeigt den Hinweis aus `plannedTitle`/`plannedHint`. Vorhandene Challenges dieses Typs aus der
 * Datenbank bleiben sichtbar.
 */
export const challengeTypes: Record<
  ChallengeType,
  { active: boolean; label: string; plannedTitle: string; plannedHint: string }
> = {
  individual: {
    active: true,
    label: 'We-Challenge',
    plannedTitle: '',
    plannedHint: '',
  },
  photo: {
    active: true,
    label: 'Bild',
    plannedTitle: '',
    plannedHint: '',
  },
  before_after: {
    active: true,
    label: 'Me-Challenge',
    plannedTitle: '',
    plannedHint: '',
  },
  wave: {
    active: false,
    label: 'Wave',
    plannedTitle: 'Wave Challenges kommen später',
    plannedHint: 'Gruppen und Vereine rufen damit bald den ganzen Kiez zu gemeinsamen Aktionen auf.',
  },
};

export const isTypeActive = (type: ChallengeType) => challengeTypes[type].active;

/**
 * Modi (Daria, 27.10.2026): Privat, Gruppe, Kiez, in dieser Reihenfolge im Umschalter oben (Feed, Erstellen,
 * „Was Du so machst“). We-Challenge, Me-Challenge und Bild lassen sich nicht mehr abschalten. Stattdessen
 * verbirgt jede Person einzelne Modi (Auge in „Dein Konto › Funktionen“) und legt einen als Standard fest,
 * der im Umschalter vorausgewählt ist. Ein Modus bleibt immer sichtbar.
 * Start: alle Modi sichtbar, Standard Kiez. Kein Modus ist nach dem Download verborgen (Daria, 08.11.2026);
 * vorher war Gruppe bis zur ersten Gruppe verborgen. Gespeichert am Konto (`profile_settings.funktionen`, seit
 * 20.12.2026, featuresAccount.ts), mit einer Kopie auf dem Gerät.
 */
export type Mode = 'private' | 'groups' | 'kiez' | 'everywhere';

// Erklärungen zu Privat, Kiez und Überall von Daria (2026-11-09)
export const MODES: { key: Mode; label: string; description: string }[] = [
  { key: 'private', label: 'Privat', description: 'Privater Feed für visuelle Notizen und private Me-Challenges' },
  { key: 'groups', label: 'Deine Gruppen', description: 'We-Challenges im kleinen Kreis, mit Edensteinen' },
  { key: 'kiez', label: 'Dein Kiez', description: 'Feed mit Beiträgen aus Deinem Kiez' },
  // Überall (Daria, 29.10.2026): alle öffentlichen Beiträge, rechts im Umschalter. Kiez zeigt nur bis 5 km.
  { key: 'everywhere', label: 'Überall', description: 'Feed mit allen Beiträgen' },
];

/** Name des Modus in Links (`?modus=privat`) */
export const MODE_SLUG: Record<Mode, string> = { private: 'privat', groups: 'gruppe', kiez: 'kiez', everywhere: 'ueberall' };
export const modeFromSlug = (slug?: string | string[]): Mode | undefined => {
  const value = (Array.isArray(slug) ? slug[0] : slug)?.toLowerCase();
  return (Object.keys(MODE_SLUG) as Mode[]).find((m) => MODE_SLUG[m] === value);
};

export type ModeState = {
  /** Sichtbare Modi in der Reihenfolge Privat, Gruppe, Kiez, Überall; nie leer */
  visible: Mode[];
  isVisible: (mode: Mode) => boolean;
  /** Standard, immer einer der sichtbaren */
  standard: Mode;
  /** Gespeicherter Stand des Kontos ist geladen */
  ready: boolean;
};

type Saved = {
  hidden?: Partial<Record<Mode, boolean>>;
  standard?: Mode;
  /** Alter Schalter „Gruppen“ (bis 27.10.2026), wird nicht mehr ausgewertet */
  groups?: boolean;
  /** Verborgene Modi aus einem alten Zielgruppen-Link sind zurückgeholt (08.11.2026) */
  linkOffen?: boolean;
  /** Alter Stand aus „Einstellungen › Feed“ (08.11.2026): Bilder und Textposts getrennt, für Kiez und Überall zusammen */
  feedHide?: { photo?: boolean; text?: boolean };
  /** Feeds, in denen Bilder und Textposts ausgeblendet sind (Funktionen, Daria, 09.11.2026) */
  postsHidden?: Partial<Record<PostFeed, boolean>>;
  /** Routine (Erinnerungen) ausgeblendet (Funktionen, Daria, 2026-11-10) */
  routineHidden?: boolean;
  /** Routine ist der Standard: Die App öffnet beim Start die Routine statt des Feeds (Daria, 2026-11-10) */
  routineStandard?: boolean;
  /** Bewegte Routine-Karten aus: keine Schräge, kein Wackeln, kein Halten und Ziehen (Daria, 2026-11-13) */
  cardMotionOff?: boolean;
  /** Katerlaute (Daria, 2026-11-30): bei Erinnerungen an, beim Hallo-Sagen aus, bis die Person sie umstellt */
  katerSounds?: Partial<KaterSounds>;
  /** Bis 2026-11-13: Kalender ausgeschaltet. Ersetzt durch einen Schalter je Kalender und für den Export (Server). */
  calendarHidden?: boolean;
  /** Mit „Nein, danke“ in der Einführung abgelehnte Funktionen (Daria, 01.12.2026), einschaltbar unter Funktionen */
  extrasOff?: Partial<Record<Extra, boolean>>;
  /** Schnellzugriff in der Leiste unten (Daria, 01.12.2026), gewählt unter Funktionen › Schaufenster oder auf der Gruppenseite */
  quick?: QuickAccess;
  /** Startwerte aus „Was möchtest Du?“ sind gesetzt (applyAreaStart, Maria Arkadieff, 2026-12-20) */
  areaStart?: boolean;
  /** Stimmungsknopf „Schau mich an“ ausgeschaltet (Maria Arkadieff, 2026-12-22), Dein Konto › Funktionen und Onboarding */
  faceOff?: boolean;
};

/**
 * Ein Platz in der Leiste unten zwischen Chats und Menü (Daria, 01.12.2026: „nur wenn Visitenkarte vorhanden“, „Also
 * want to be able to turn on a fast button for my showcase“). Er führt zum eigenen Schaufenster, zu dessen Karte oder
 * zur eigenen Karte im Team. Angeboten wird nur, was es gibt (account/features.tsx). Gespeichert am Konto wie die übrige
 * Funktionswahl (20.12.2026): Gruppen und Schaufenster gehören dem Konto, also gilt der Platz auf jedem Gerät.
 * `group` (Daria, 01.12.2026: „Das ist meine primäre Gruppe … ich sollte hier jetzt zum Schnellmenü unten hinzufügen
 * können“): führt in den Feed einer Gruppe, eingeschaltet auf deren Seite unter Gruppeneinstellungen.
 */
export type QuickAccess = { kind: 'showcase' | 'card' | 'person' | 'group'; id: string };

/**
 * Funktionen, nach denen die Einführung direkt vor ihrer Seite fragt (Daria, 01.12.2026). „Nein, danke“ blendet die
 * Seite und die Funktion aus; unter Dein Konto › Funktionen lässt sie sich wieder einschalten. Standard: an.
 */
export type Extra = 'schaufenster' | 'weiterposten' | 'kalender';

/** Feeds, in denen sich Bilder und Textposts abschalten lassen */
export type PostFeed = 'kiez' | 'everywhere';

const START_STANDARD: Mode = 'kiez';
const KEY = (userId: string) => `kiez-features:${userId}`;
/** Modus aus einem Link, gemerkt bis nach der Anmeldung */
const LINK_KEY = 'kiez-modus-link';
/**
 * Ein Link setzt nur den Standard und verbirgt nichts (Daria, 08.11.2026). Vom 27.10. bis 08.11.2026 verbarg er
 * alle anderen Modi; diese Geräte bekommen die Modi beim nächsten Laden zurück (`ausLinkVerborgen`).
 */
const LINK_HIDES_OTHERS = false;

let loadedFor: string | undefined;
/** Konto, dessen gespeicherter Stand fertig geladen ist */
let readyFor: string | undefined;
let saved: Saved = {};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function store(userId: string, next: Saved) {
  const before = saved;
  saved = next;
  emit();
  AsyncStorage.setItem(KEY(userId), JSON.stringify(saved)).catch(() => {});
  if (accountFor === userId) writeAccount(userId);
  else {
    // Konto hat noch nicht geantwortet (lädt, offline): Änderung merken, sie geht beim Zusammenführen mit
    for (const key of changedKeysOf(before, next)) changedBeforeAccount.add(key);
    if (loadedFor === userId) syncAccount(userId);
  }
}

// ---------- Am Konto (profile_settings.funktionen, Maria Arkadieff, 20.12.2026) ----------

/** So lange wartet ein Gerät ohne eigene Kopie beim Start auf das Konto */
const ACCOUNT_WAIT_MS = 2500;
/** Konto, dessen Stand vom Server geladen und mit dem Gerät zusammengeführt ist */
let accountFor: string | undefined;
/** Oberste Schlüssel, die auf dem Gerät geändert wurden, bevor das Konto geantwortet hat */
const changedBeforeAccount = new Set<string>();
let syncing: string | undefined;
let writing: Promise<void> = Promise.resolve();

/** Nur für die angemeldete Person, nicht im Beispieldaten-Modus */
async function signedIn(userId: string): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id === userId;
}

/**
 * Stand vom Konto holen und mit dem Gerät zusammenführen (combine). Ohne Netz bleibt still der Stand vom Gerät; beim nächsten Schalten fragt die App erneut.
 */
async function syncAccount(userId: string) {
  if (syncing === userId || accountFor === userId) return;
  syncing = userId;
  try {
    if (!(await signedIn(userId))) return;
    const { data, error } = await supabase.from('profile_settings').select('funktionen').eq('user_id', userId).maybeSingle();
    if (error || !data || loadedFor !== userId) return;
    const { state, upload } = combine(saved, (data as { funktionen: unknown }).funktionen, [...changedBeforeAccount]);
    changedBeforeAccount.clear();
    accountFor = userId;
    saved = state as Saved;
    emit();
    AsyncStorage.setItem(KEY(userId), JSON.stringify(saved)).catch(() => {});
    if (upload) writeAccount(userId);
  } catch {
    // Gerätestand gilt weiter
  } finally {
    if (syncing === userId) syncing = undefined;
  }
}

/** Neuesten Stand ans Konto schreiben, nacheinander, damit ein älterer nie einen neueren überholt */
function writeAccount(userId: string) {
  writing = writing.then(async () => {
    if (accountFor !== userId) return;
    const funktionen = accountPart(saved);
    if (JSON.stringify(funktionen).length > ACCOUNT_MAX_BYTES) return;
    await supabase.from('profile_settings').update({ funktionen }).eq('user_id', userId);
  }).catch(() => {});
}

/** Läuft gerade ein Laden, wartet `turnOnGroups` darauf */
let loading: Promise<void> = Promise.resolve();

function load(userId: string): Promise<void> {
  if (loadedFor === userId) return loading;
  loading = readSaved(userId);
  return loading;
}

async function readSaved(userId: string) {
  loadedFor = userId;
  accountFor = undefined;
  changedBeforeAccount.clear();
  saved = {};
  emit();
  try {
    const raw = await AsyncStorage.getItem(KEY(userId));
    if (loadedFor !== userId) return;
    saved = raw ? JSON.parse(raw) : {};
    // Neues Gerät ohne Kopie: kurz auf das Konto warten, damit die App nicht erst mit allem an startet
    if (!raw) await Promise.race([syncAccount(userId), new Promise((done) => setTimeout(done, ACCOUNT_WAIT_MS))]);
    if (loadedFor !== userId) return;
    readyFor = userId;
    if (hiddenByLink(saved)) {
      saved = { ...saved, hidden: {}, linkOffen: true };
      AsyncStorage.setItem(KEY(userId), JSON.stringify(saved)).catch(() => {});
    }
    emit();
    const linked = modeFromSlug((await AsyncStorage.getItem(LINK_KEY)) ?? undefined);
    if (linked && loadedFor === userId) {
      await AsyncStorage.removeItem(LINK_KEY);
      applyLinkMode(userId, linked);
    }
  } catch {
    if (loadedFor === userId) {
      readyFor = userId;
      emit();
    }
  }
  if (loadedFor === userId) syncAccount(userId);
}

/** Stand aus einem alten Zielgruppen-Link: genau ein Modus sichtbar, und das ist der Standard */
function hiddenByLink(s: Saved): boolean {
  if (s.linkOffen || !s.hidden || !s.standard) return false;
  const shown = MODES.map((m) => m.key).filter((m) => !s.hidden?.[m]);
  return shown.length === 1 && shown[0] === s.standard;
}

/**
 * Der Kiez ist immer sichtbar und hat keinen Schalter, weder im Onboarding noch unter Dein Konto › Funktionen
 * (Maria Arkadieff, 2026-12-20: „Kiez Switch in Features-Liste … ausblenden, damit insgesamt weniger Switches da
 * sind“). Ein früher gespeichertes „Kiez aus“ zählt nicht mehr, sonst käme niemand mehr an den Kiez heran.
 */
const hiddenOf = (s: Saved): Record<Mode, boolean> => ({
  private: s.hidden?.private ?? false,
  groups: s.hidden?.groups ?? false,
  kiez: false,
  everywhere: s.hidden?.everywhere ?? false,
});

function stateOf(s: Saved): ModeState {
  const hidden = hiddenOf(s);
  const shown = MODES.map((m) => m.key).filter((m) => !hidden[m]);
  const visible: Mode[] = shown.length ? shown : [START_STANDARD];
  const wanted = s.standard ?? START_STANDARD;
  return {
    visible,
    isVisible: (mode) => visible.includes(mode),
    standard: visible.includes(wanted) ? wanted : visible[0],
    ready: !!loadedFor && readyFor === loadedFor,
  };
}

/** Modus verbergen oder zeigen. Der letzte sichtbare bleibt sichtbar. */
export function setModeHidden(userId: string, mode: Mode, hide: boolean) {
  const hidden = { ...hiddenOf(saved), [mode]: hide };
  if (MODES.every((m) => hidden[m.key])) return;
  store(userId, { ...saved, hidden });
}

/** Standardmodus festlegen; ein verborgener Modus wird dabei wieder sichtbar. Routine ist dann nicht mehr Standard. */
export function setStandardMode(userId: string, mode: Mode) {
  store(userId, { ...saved, standard: mode, routineStandard: false, hidden: { ...hiddenOf(saved), [mode]: false } });
}

/**
 * Routine als Standard (Daria, 2026-11-10): Die App öffnet beim Start die Routine. Der Modus, der vorher Standard war,
 * bleibt im Feed vorausgewählt. Routine wird dabei wieder eingeblendet.
 */
export function setRoutineStandard(userId: string) {
  store(userId, { ...saved, routineStandard: true, routineHidden: false });
}
/** Gespeichert ist Routine als Standard; ob Routine verfügbar ist, prüft `useRoutineIsStandard` in `routine.ts` */
export function useRoutineStandardSaved(): boolean {
  useModes();
  return !!saved.routineStandard;
}

/**
 * Bilder und Textposts (Posts ohne Challenge) im Kiez- und im Überall-Feed zeigen (Dein Konto › Funktionen, Daria, 09.11.2026).
 * Standard: an. Eigene Beiträge bleiben immer sichtbar. Ersetzt „Einstellungen › Feed“ vom 08.11.2026: Wer dort Bilder und
 * Textposts beide ausgeblendet hatte, hat sie jetzt in beiden Feeds aus.
 */
const postsHiddenOf = (s: Saved): Record<PostFeed, boolean> => {
  const legacy = !!(s.feedHide?.photo && s.feedHide?.text);
  return { kiez: s.postsHidden?.kiez ?? legacy, everywhere: s.postsHidden?.everywhere ?? legacy };
};

export function setPostsShown(userId: string, feed: PostFeed, show: boolean) {
  store(userId, { ...saved, postsHidden: { ...postsHiddenOf(saved), [feed]: !show } });
}

/** Ob Bilder und Textposts im Kiez- bzw. Überall-Feed zu sehen sind */
export function usePostsShown(): Record<PostFeed, boolean> {
  useModes();
  const hidden = postsHiddenOf(saved);
  return { kiez: !hidden.kiez, everywhere: !hidden.everywhere };
}

/** Routine im Feed zeigen oder ausblenden (Dein Konto › Funktionen, Daria, 2026-11-10). Standard: an. */
export function setRoutineShown(userId: string, show: boolean) {
  store(userId, { ...saved, routineHidden: !show });
}
/**
 * Bewegte Karten in der Routine (Dein Konto › Funktionen, Daria, 2026-11-13): Schräge, Wackeln bei Dringendem und
 * Halten und Ziehen als ein Paket. Standard: an. Gespeichert am Konto.
 */
export function setCardMotion(userId: string, on: boolean) {
  store(userId, { ...saved, cardMotionOff: !on });
}
export function useCardMotion(): boolean {
  useModes();
  return !saved.cardMotionOff;
}

/**
 * Katerlaute (Dein Konto › Funktionen, Daria, 2026-11-30: „An bei Benachrichtigungen, ansonsten aus“):
 * - `reminders`: Laut, wenn der Kater im Feed erinnert oder drängelt. Standard: an.
 * - `hello`: Laut, wenn die Person den Kater antippt oder Hallo sagt. Standard: aus, als bewusste Ausnahme von der
 *   Regel „Keine Funktion ist aus“ (AGENTS.md), damit kein Ton überrascht.
 * Gespeichert nur auf dem Gerät, pro Konto, denn Ton ist eine Frage des Geräts (DEVICE_ONLY in featuresAccount.ts).
 */
export type KaterSounds = { reminders: boolean; hello: boolean };
const KATER_SOUNDS_START: KaterSounds = { reminders: true, hello: false };
const katerSoundsOf = (s: Saved): KaterSounds => ({ ...KATER_SOUNDS_START, ...s.katerSounds });

export function setKaterSound(userId: string, key: keyof KaterSounds, on: boolean) {
  store(userId, { ...saved, katerSounds: { ...katerSoundsOf(saved), [key]: on } });
}
export function useKaterSounds(): KaterSounds {
  useModes();
  return katerSoundsOf(saved);
}
/** Für Stellen außerhalb von React, z. B. einen Laut aus einem Timer */
export const katerSoundsNow = (): KaterSounds => katerSoundsOf(saved);

export function setExtraShown(userId: string, key: Extra, show: boolean) {
  store(userId, { ...saved, extrasOff: { ...saved.extrasOff, [key]: !show } });
}

/** Ob eine Funktion aus der Einführung an ist (nicht mit „Nein, danke“ abgelehnt) */
export function useExtrasShown(): Record<Extra, boolean> {
  useModes();
  const off = saved.extrasOff ?? {};
  return { schaufenster: !off.schaufenster, weiterposten: !off.weiterposten, kalender: !off.kalender };
}

/**
 * Startwerte im Onboarding „Was möchtest Du?“ (Maria Arkadieff, 2026-12-20, „default aus“ an den ersten beiden Zeilen,
 * dazu „Posts von überall sehen“ mit „Das auch aus als default“): „mich organisieren“ (Routine und Kalender), „privat
 * speichern“ (Modus Privat) und „Posts von überall sehen“ (Modus Überall) beginnen aus. Bewusste Ausnahme von der
 * Regel „Keine Funktion ist aus“ (AGENTS.md), mit Marias Entscheidung. Gilt einmal je Konto, beim ersten Öffnen des
 * Schritts: Wer zurück- und wieder vorgeht oder schon geschaltet hat, behält seine Wahl. Wer das Onboarding schon hinter
 * sich hat, sieht den Schritt nicht mehr, für sie bleibt alles, wie es ist.
 */
export function applyAreaStart(userId: string) {
  if (loadedFor !== userId || readyFor !== userId || saved.areaStart) return;
  store(userId, {
    ...saved,
    areaStart: true,
    routineHidden: true,
    // Die Kamera gehört zum Organisieren und braucht ein bewusstes Ja (Maria Arkadieff, 2026-12-22: „wenn beim
    // Onboarding ausgewählt“). Wer das Onboarding schon hinter sich hat, behält den Knopf.
    faceOff: true,
    routineStandard: false,
    extrasOff: { ...saved.extrasOff, kalender: true },
    hidden: { ...hiddenOf(saved), private: true, everywhere: true },
  });
}

export function setQuickAccess(userId: string, quick: QuickAccess | null) {
  store(userId, { ...saved, quick: quick ?? undefined });
}
/**
 * Gewählter Schnellzugriff. Schaufenster und Karten sind aus, solange das eigene Schaufenster unter Funktionen
 * ausgeschaltet ist; eine Gruppe, solange Gruppen ausgeblendet sind. Ob es die Gruppe noch gibt, prüft die Leiste.
 */
export function useQuickAccess(): QuickAccess | null {
  const modes = useModes();
  const q = saved.quick;
  if (!q?.id) return null;
  if (q.kind === 'group') return modes.isVisible('groups') ? q : null;
  if (saved.extrasOff?.schaufenster || !['showcase', 'card', 'person'].includes(q.kind)) return null;
  return q;
}

/**
 * Stimmungsknopf „Schau mich an“ im „Moin! Wie geht’s?“ der Routine (Maria Arkadieff, 2026-12-22). Am Konto wie die
 * übrige Funktionswahl. Ob die Funktion für die Person freigeschaltet ist, sagt `useFaceLookAvailable` (faceLook.ts).
 */
export function setFaceShown(userId: string, show: boolean) {
  store(userId, { ...saved, faceOff: !show });
}
export function useFaceShown(): boolean {
  useModes();
  return !saved.faceOff;
}

export function useRoutineShown(): boolean {
  useModes();
  return !saved.routineHidden;
}

/** Aktueller Stand der Modi */
export function useModes(): ModeState {
  const { currentUserId } = useStore();
  const [, rerender] = useState(0);
  useEffect(() => {
    const l = () => rerender((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  useEffect(() => {
    if (currentUserId) load(currentUserId);
  }, [currentUserId]);
  return stateOf(saved);
}

/**
 * Gruppe gegründet oder beigetreten: Gruppe wird sichtbar, damit der Reiter im Feed erscheint.
 * Kommt jemand über einen Einladungslink direkt aus dem Onboarding, ist der Stand noch nicht geladen.
 * Dann lädt die App ihn erst, sonst ginge das Einschalten verloren (Daria, 07.11.2026).
 */
export async function turnOnGroups(userId: string | undefined) {
  if (!userId) return;
  if (loadedFor !== userId) await load(userId);
  else await loading;
  if (loadedFor !== userId || !hiddenOf(saved).groups) return;
  store(userId, { ...saved, hidden: { ...hiddenOf(saved), groups: false } });
}

/**
 * Link für eine Zielgruppe, z. B. `…/app/?modus=privat` (Daria, 27.10.2026): Der Modus wird Standard und ist
 * im Umschalter vorausgewählt. Vor der Anmeldung bleibt er auf dem Gerät gemerkt und gilt danach.
 */
export function rememberLinkMode(slug?: string | string[]) {
  const mode = modeFromSlug(slug);
  if (!mode) return;
  if (loadedFor) applyLinkMode(loadedFor, mode);
  else AsyncStorage.setItem(LINK_KEY, MODE_SLUG[mode]).catch(() => {});
}

function applyLinkMode(userId: string, mode: Mode) {
  const hidden = LINK_HIDES_OTHERS
    ? { private: mode !== 'private', groups: mode !== 'groups', kiez: mode !== 'kiez', everywhere: mode !== 'everywhere' }
    : { ...hiddenOf(saved), [mode]: false };
  store(userId, { ...saved, standard: mode, routineStandard: false, hidden });
}
