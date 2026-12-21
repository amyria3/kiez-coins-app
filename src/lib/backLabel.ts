import { useEffect, useSyncExternalStore } from 'react';
import { usePathname, useRouter } from 'expo-router';

import { t } from '../data/texts';
import { parentOf } from './goBack';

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

/** Im Wurzel-Layout: führt die Liste der besuchten Adressen */
export function trackPath(pathname: string) {
  if (visited[visited.length - 1] === pathname) return;
  if (visited[visited.length - 2] === pathname) visited.pop();
  else visited.push(pathname);
  if (visited.length > 50) visited.shift();
  version += 1;
  listeners.forEach((l) => l());
}

/** Von `PageHead`: so heißt diese Seite */
export function useRegisterTitle(title: string) {
  const pathname = usePathname();
  useEffect(() => {
    if (title) titles.set(pathname, title);
  }, [pathname, title]);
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
  { match: (p) => p === '/chat' || p.startsWith('/chat/'), label: 'Zurück zu den Chats' },
  { match: (p) => p === '/routine', label: 'Zurück zur Routine' },
];

/** Einzelne Dinge ohne bekannten Titel (vor dem ersten Besuch): nach ihrer Art */
const KIND: { match: (p: string) => boolean; label: string }[] = [
  { match: (p) => /^\/schaufenster\/[^/]+$/.test(p), label: 'Zurück zum Schaufenster' },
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
  useSyncExternalStore(subscribe, () => version, () => version);
  const previous = visited[visited.length - 1] === pathname ? visited[visited.length - 2] : visited[visited.length - 1];
  const target = router.canGoBack() && previous ? previous : parentOf(pathname);
  return backLabelFor(target);
}
