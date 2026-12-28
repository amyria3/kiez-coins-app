import { useSyncExternalStore } from 'react';
import { I18nManager, Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';

import { germanOverlays, type Gender, type LanguagePack } from './i18n/gender';
import { formatTemplate } from './plural';

/**
 * Texte und Sprachen.
 *
 * Alle Texte stehen auf Deutsch im Code. `t(original)` liefert die Fassung in der gewählten Sprache:
 * - Deutsch: Darias Fassung aus der Tabelle `app_texts` (Spalte `text`), sonst das Original.
 * - Andere Sprachen: die Spalte der Sprache in `app_texts` (z. B. `en`), sonst die Übersetzung aus
 *   `packages/sprache/i18n/<sprache>.json`, sonst die DeepL-Übersetzung aus `packages/sprache/i18n/auto/<sprache>.json`
 *   (`scripts/i18n-auto.mjs`, füllt nur Lücken), sonst das deutsche Original.
 * - Die Dateien einer Sprache lädt die App erst, wenn jemand sie nutzt (`packages/sprache/i18n/packs/<sprache>.ts`,
 *   Daria, 2026-11-23: schnellerer Start der Web-App, z. B. nach dem Scannen einer Digitalen Visitenkarte).
 *
 * Platzhalter in geschweiften Klammern, z. B. „Ahoi, {anrede}!“, setzt die App ein. Übersetzungen können
 * Mehrzahlformen enthalten: „{n, plural, one {# день} few {# дні} many {# днів} other {# дня}}“.
 *
 * Geschlecht (Daria, 24.10.2026): Die Grundfassung jeder Sprache ist „unbestimmt“. Ergänzungen in
 * `packages/sprache/i18n/<sprache>.<er|sie|person>.json` (auch `de`) enthalten nur Texte, die je nach Geschlecht abweichen.
 * `t()` nimmt das Geschlecht der Person, die die App benutzt (Texte an Dich). `tAbout(person, …)` nimmt das
 * Geschlecht der Person, über die der Text spricht (Pronomen, „Initiator“/„Initiatorin“).
 *
 * Die geänderten Texte aus `app_texts` lädt die App selbst (`packages/daten/lib/textsRemote.ts`) und reicht sie mit
 * `setTextOverrides` herein; dieses Modul fragt keine Datenbank.
 *
 * Neue Texte in die Tabelle bringen: `node scripts/app-texts.mjs` erzeugt SQL für den SQL-Editor.
 * Übersetzungen ergänzen: `node scripts/i18n.mjs` listet fehlende Texte je Sprache.
 */

// Reihenfolge nach Alter der Sprache, die älteste zuerst (Daria, 26.10.2026)
export const languages = [
  { code: 'he', name: 'עברית' },
  { code: 'ar', name: 'العربية' },
  { code: 'en', name: 'English' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'uk', name: 'Українська' },
  { code: 'ru', name: 'Русский' },
] as const;
export type Lang = (typeof languages)[number]['code'];
export const otherLanguages = ['en', 'fr', 'uk', 'ru', 'ar', 'he'] as const;
export type OtherLang = (typeof otherLanguages)[number];
const RTL = new Set<Lang>(['ar', 'he']);
export const isRtl = (l: Lang = lang) => RTL.has(l);

// Sprachpakete: Übersetzung von Hand, DeepL für die Lücken, Ergänzungen nach Geschlecht. Im Web je eine eigene Datei.
const packLoaders: Record<OtherLang, () => Promise<{ default: LanguagePack }>> = {
  en: () => import('./i18n/packs/en'),
  fr: () => import('./i18n/packs/fr'),
  uk: () => import('./i18n/packs/uk'),
  ru: () => import('./i18n/packs/ru'),
  ar: () => import('./i18n/packs/ar'),
  he: () => import('./i18n/packs/he'),
};
const packs: Partial<Record<OtherLang, LanguagePack>> = {};
const pending: Partial<Record<OtherLang, Promise<void>>> = {};

/** Sprachpaket laden, falls noch nicht da. Ohne Netz bleibt das deutsche Original. */
export function loadLanguagePack(l: Lang): Promise<void> {
  if (l === 'de' || packs[l]) return Promise.resolve();
  pending[l] ??= packLoaders[l]()
    .then((m) => {
      packs[l] = m.default;
      notify();
    })
    .catch(() => {
      delete pending[l];
    });
  return pending[l];
}

/** Alle Sprachpakete, für den Texte-Editor */
export const loadAllLanguagePacks = () => Promise.all(otherLanguages.map(loadLanguagePack));

const LANG_KEY = 'app_language';
const GENDER_KEY = 'app_gender';

/** Grammatisches Geschlecht der Person, die die App benutzt */
let gender: Gender = 'person';

let lang: Lang = 'de';
/** 'auto': Sprache des Handys */
let choice: Lang | 'auto' = 'auto';
let overrides = new Map<string, string>();
let cms: Partial<Record<OtherLang, Map<string, string>>> = {};
let version = 0;
const listeners = new Set<() => void>();
const notify = () => {
  version += 1;
  listeners.forEach((l) => l());
};

/** Leerraum wie in JSX zusammenfassen, damit Zeilenumbrüche im Code den Schlüssel nicht ändern. */
export const normalizeText = (s: string) => s.replace(/\s+/g, ' ').trim();

const supported = (code?: string | null): Lang | undefined => languages.find((l) => l.code === code)?.code;

/** Sprache des Handys, wenn die App sie kann, sonst Deutsch */
export function deviceLanguage(): Lang {
  try {
    for (const locale of getLocales()) {
      const code = supported(locale.languageCode);
      if (code) return code;
    }
  } catch {
    // ohne Angabe: Deutsch
  }
  return 'de';
}

function applyDirection() {
  const rtl = isRtl();
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = rtl ? 'rtl' : 'ltr';
      document.documentElement.lang = lang;
    }
    return;
  }
  I18nManager.allowRTL(true);
  if (I18nManager.isRTL !== rtl) I18nManager.forceRTL(rtl);
}

/** true, wenn die Schreibrichtung erst nach einem Neustart der App stimmt (iOS, Android) */
export const needsRestartForDirection = () => Platform.OS !== 'web' && I18nManager.isRTL !== isRtl();

export const getLanguage = () => lang;

/**
 * Zählt Sprachwechsel durch `setLanguage`, nicht das Laden beim Start. Die Navigation baut sich nur bei einem
 * echten Wechsel neu auf. Startete die App nach dem Zeitlimit, bevor die gespeicherte Sprache geladen war, warf
 * deren Ankunft sonst jede offene Seite weg, und die App wirkte wie neu geladen (Daria, 2026-11-13).
 */
let languageChanges = 0;
export const getLanguageChanges = () => languageChanges;

/** Geschlecht für Texte an Dich. Kommt aus dem Profil und liegt zusätzlich auf dem Gerät. */
export async function setGender(next: Gender) {
  if (next === gender) return;
  gender = next;
  notify();
  try {
    await AsyncStorage.setItem(GENDER_KEY, next);
  } catch {
    // gilt dann bis zum Neustart
  }
}

async function loadGender() {
  try {
    const saved = await AsyncStorage.getItem(GENDER_KEY);
    if (saved === 'er' || saved === 'sie' || saved === 'person') gender = saved;
  } catch {
    // unbestimmt
  }
}
export const getLanguageChoice = () => choice;

/** Sprache wählen. 'auto' folgt dem Handy. */
export async function setLanguage(next: Lang | 'auto') {
  languageChanges += 1;
  choice = next;
  lang = next === 'auto' ? deviceLanguage() : next;
  await loadLanguagePack(lang);
  applyDirection();
  notify();
  try {
    await AsyncStorage.setItem(LANG_KEY, next);
  } catch {
    // Auswahl gilt dann nur bis zum Neustart
  }
}

/**
 * Sprache der Website als Vorgabe (Daria, 08.11.2026): Wer auf kiezcoins.de eine Sprache wählt und danach die App
 * öffnet, startet in dieser Sprache. Web: `?sprache=en` am Link zur Web-App oder die Wahl, die sich die Website im
 * selben Browser gemerkt hat (`kc_website_sprache`). Android: der Link `kiezcoins:///?sprache=en` aus den Download-Schritten.
 */
const SITE_KEY = 'kc_website_sprache';
const languageInUrl = (url?: string | null) => supported(url?.match(/[?&]sprache=([a-z]{2})\b/)?.[1]);

async function websiteLanguage(): Promise<Lang | undefined> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return undefined;
    try {
      return languageInUrl(window.location.search) ?? supported(window.localStorage.getItem(SITE_KEY));
    } catch {
      return undefined;
    }
  }
  try {
    return languageInUrl(await Linking.getInitialURL());
  } catch {
    return undefined;
  }
}

/** Beim Start: gespeicherte Wahl, sonst Sprache der Website, sonst Handysprache */
export async function loadLanguage() {
  let saved: string | null = null;
  try {
    saved = await AsyncStorage.getItem(LANG_KEY);
    choice = saved === 'auto' || !saved ? 'auto' : (supported(saved) ?? 'auto');
  } catch {
    choice = 'auto';
  }
  if (!saved) {
    const site = await websiteLanguage();
    if (site) {
      choice = site;
      AsyncStorage.setItem(LANG_KEY, site).catch(() => {});
    } else if (Platform.OS !== 'web') {
      // App lief schon ohne Wahl und wird jetzt über den Link aus den Download-Schritten geöffnet
      const sub = Linking.addEventListener('url', ({ url }) => {
        const l = languageInUrl(url);
        if (!l) return;
        sub.remove();
        AsyncStorage.getItem(LANG_KEY)
          .then((now) => (now ? undefined : setLanguage(l)))
          .catch(() => {});
      });
    }
  }
  await loadGender();
  lang = choice === 'auto' ? deviceLanguage() : choice;
  await loadLanguagePack(lang);
  applyDirection();
  notify();
}

/** Eine Zeile aus `app_texts`, die vom Code abweicht: deutsche Fassung (`text`) und/oder Übersetzungen. */
export type TextRow = { original: string; text?: string | null } & Partial<Record<OtherLang, string | null>>;

/**
 * Geänderte Texte aus der Datenbank übernehmen. Die Texte kommen von außen herein (packages/daten/lib/textsRemote.ts lädt
 * sie aus Supabase), damit dieses Modul ohne Datenbank läuft und später in ein Paket für mehrere Apps passt
 * (Paketschnitt im Fahrplan Kalender-App, 28.12.2026). Ohne Aufruf gelten die Texte im Code.
 */
export function setTextOverrides(rows: readonly TextRow[]) {
  const next = new Map<string, string>();
  const nextCms: Partial<Record<OtherLang, Map<string, string>>> = {};
  for (const row of rows) {
    const key = normalizeText(row.original);
    const value = row.text?.trim();
    if (value && normalizeText(value) !== key) next.set(key, value);
    for (const l of otherLanguages) {
      const v = row[l]?.trim();
      if (v) (nextCms[l] ??= new Map()).set(key, v);
    }
  }
  overrides = next;
  cms = nextCms;
  notify();
}

/** „{n, plural, one {# Tag} other {# Tage}}“ auflösen, dann Platzhalter einsetzen (packages/sprache/plural.ts) */
export function format(template: string, vars?: Record<string, string | number | null | undefined>, l: Lang = lang): string {
  return formatTemplate(template, vars, l);
}

/** Fassung in der gewählten Sprache, ohne Platzhalter einzusetzen. `g`: Geschlecht, nach dem sich der Text richtet. */
export function lookup(original: string, l: Lang = lang, g: Gender = gender): string {
  const key = normalizeText(original);
  if (l === 'de') return overrides.get(key) ?? germanOverlays[g]?.[key] ?? original;
  const pack = packs[l];
  return cms[l]?.get(key) ?? pack?.overlays[g]?.[key] ?? pack?.main[key] ?? pack?.auto[key] ?? overrides.get(key) ?? original;
}

/**
 * Text in der gewählten Sprache. `vars` füllt Platzhalter wie {anrede}.
 * Ohne Übersetzung bleibt der deutsche Text.
 */
export function t(original: string, vars?: Record<string, string | number | null | undefined>): string {
  return format(lookup(original), vars);
}

/**
 * Text über eine andere Person: richtet sich nach deren Geschlecht („er“, „sie“, unbestimmt).
 * Gruppenkonten haben eigene Sätze im Plural und kommen hier nicht hin.
 */
export function tAbout(
  person: { gender?: Gender } | null | undefined,
  original: string,
  vars?: Record<string, string | number | null | undefined>,
): string {
  return format(lookup(original, lang, person?.gender ?? 'person'), vars);
}

/** Wie `t`, behält aber Leerraum am Anfang und Ende (Textstücke zwischen anderen Elementen). */
export function tPadded(original: string): string {
  const key = normalizeText(original);
  if (!key) return original;
  const translated = t(key);
  if (translated === key) return original;
  const lead = /^\s/.test(original) ? ' ' : '';
  const trail = /\s$/.test(original) ? ' ' : '';
  return lead + translated + trail;
}

/** Für Komponenten: rendert neu, sobald Texte oder Sprache wechseln. */
export function useTexts(): typeof t {
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
    () => version,
  );
  return t;
}

/** Sprache für Datum und Zahlen, z. B. 'de-DE' */
export const localeTag = () => ({ de: 'de-DE', en: 'en-GB', fr: 'fr-FR', uk: 'uk-UA', ru: 'ru-RU', ar: 'ar', he: 'he-IL' })[lang];

/** Für den Editor: mitgelieferte Übersetzung eines Texts */
export const bundledTranslation = (original: string, l: OtherLang): string | undefined => packs[l]?.main[normalizeText(original)];
