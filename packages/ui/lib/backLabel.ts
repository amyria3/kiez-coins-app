import { useEffect, useSyncExternalStore } from 'react';
import { useIsFocused, usePathname, useRouter } from 'expo-router';

import { t } from '@kiezcoins/sprache/texts';
import { parentOf, usePageTree } from './goBack';

/**
 * „‹ Zurück zu …“ auf jeder Unterseite (Maria Arkadieff, 2026-12-21, UX_UI_Regeln „Jeder Weg führt zurück“: „auf
 * Unterseiten steht „Zurück zu …“ mit Pfeil nach links vor dem Label“). Der Name sagt, wohin der Pfeil wirklich führt:
 * mit Verlauf zur vorigen Seite (`router.back()`), ohne Verlauf eine Ebene höher (`parentOf`, wie `useGoBack`).
 *
 * Woher der Name kommt: Seiten mit Titel (`PageHead`) melden ihn hier an, so heißt das Ziel wie seine Überschrift.
 * Haupt-Reiter und Übersichten haben einen festen Satz (`FIXED`), Einzelnes ohne bekannten Titel einen nach seiner Art
 * (`KIND`).
 */

/** Zuletzt besuchte Adressen, so wie der Stapel der Navigation sie hält (vorwärts anhängen, zurück abnehmen) */
const visited: string[] = [];
/** Titel je Adresse, angemeldet von `PageHead` */
const titles = new Map<string, string>();

let version = 0;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Adresse, die gleich umbenannt wird (siehe `renamePath`) */
let renaming: string | undefined;

/**
 * Vor einem Umbenennen der Adresse ohne neuen Schritt im Verlauf aufrufen (Id → Kurzname, ShowcaseRoute): Die nächste
 * Adresse nach `from` ersetzt `from`, statt ein Schritt zu sein. Sonst zählte die alte Adresse als vorige Seite: Auf der
 * Visitenkarte stand „Zurück zu „Digitale Visitenkarte““ statt „Zurück zum Schaufenster“ (Maria Arkadieff, 2026-12-23).
 */
export function renamePath(from: string) {
  renaming = from;
}

/** Im Wurzel-Layout: führt die Liste der besuchten Adressen */
export function trackPath(pathname: string) {
  if (visited[visited.length - 1] === pathname) return;
  // Die Seite meldet das Umbenennen, bevor das Layout ihre alte Adresse eingetragen hat; ersetzt wird erst danach
  if (renaming && renaming !== pathname && visited[visited.length - 1] === renaming) {
    const old = renaming;
    renaming = undefined;
    const title = titles.get(old);
    if (title) titles.set(pathname, title);
    visited[visited.length - 1] = pathname;
    version += 1;
    listeners.forEach((l) => l());
    return;
  }
  if (visited[visited.length - 2] === pathname) visited.pop();
  else visited.push(pathname);
  if (visited.length > 50) visited.shift();
  version += 1;
  listeners.forEach((l) => l());
}

/**
 * Von `PageHead`: so heißt diese Seite. Nur die sichtbare Seite meldet sich an: `usePathname` ist die Adresse ganz oben,
 * Seiten darunter im Stapel trügen ihren Titel sonst unter fremder Adresse ein (2026-12-23).
 */
export function useRegisterTitle(title: string) {
  const pathname = usePathname();
  const focused = useIsFocused();
  useEffect(() => {
    if (title && focused) titles.set(pathname, title);
  }, [pathname, title, focused]);
}

/** Feste Ziele: Haupt-Reiter und Übersichten, als ganzer Satz (Deutsch beugt den Namen). Gehen dem Titel vor. */
const FIXED: { match: (p: string) => boolean; label: string }[] = [
  { match: (p) => p === '/feed/routine', label: 'Zurück zur Routine' },
  { match: (p) => p === '/' || p === '/feed' || p.startsWith('/feed/'), label: 'Zurück zum Feed' },
  { match: (p) => p === '/me' || p.startsWith('/me/'), label: 'Zurück zu „Was Du so machst“' },
  { match: (p) => p === '/account', label: 'Zurück zu Deinem Konto' },
  { match: (p) => p === '/groups', label: 'Zurück zu Deinen Gruppen' },
  { match: (p) => p === '/visitenkarten', label: 'Zurück zu Deinen Visitenkarten' },
  { match: (p) => p === '/schaufenster', label: 'Zurück zu Schaufenster verwalten' },
  // Ein Schaufenster zeigt seinen Namen ohne Seitentitel; angemeldet wäre nur „Schaufenster“ vom Laden (2026-12-23)
  { match: (p) => /^\/schaufenster\/[^/]+$/.test(p) && p !== '/schaufenster/alle' && p !== '/schaufenster/beitreten', label: 'Zurück zum Schaufenster' },
  { match: (p) => p === '/chat' || p.startsWith('/chat/'), label: 'Zurück zu den Chats' },
  { match: (p) => p === '/routine', label: 'Zurück zur Routine' },
];

/** Einzelne Dinge ohne bekannten Titel (vor dem ersten Besuch): nach ihrer Art */
const KIND: { match: (p: string) => boolean; label: string }[] = [
  { match: (p) => /^\/groups\/[^/]+$/.test(p), label: 'Zurück zur Gruppe' },
  { match: (p) => /^\/user\/[^/]+$/.test(p), label: 'Zurück zum Profil' },
  { match: (p) => /^\/challenge\/[^/]+$/.test(p), label: 'Zurück zum Post' },
];

export function backLabelFor(target: string): string | undefined {
  const fixed = FIXED.find((k) => k.match(target));
  if (fixed) return t(fixed.label);
  const title = titles.get(target);
  if (title) return t('Zurück zu „{name}“', { name: title });
  const kind = KIND.find((k) => k.match(target));
  return kind ? t(kind.label) : undefined;
}

/** Name des Wegs zurück für diese Seite, oder `undefined`, wenn das Ziel keinen Namen hat (dann bleibt der Pfeil allein) */
export function useBackLabel(): string | undefined {
  const pathname = usePathname();
  const router = useRouter();
  const tree = usePageTree();
  useSyncExternalStore(subscribe, () => version, () => version);
  const previous = visited[visited.length - 1] === pathname ? visited[visited.length - 2] : visited[visited.length - 1];
  const target = router.canGoBack() && previous ? previous : parentOf(pathname, tree);
  return backLabelFor(target);
}
