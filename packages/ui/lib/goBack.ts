import { createContext, useCallback, useContext } from 'react';
import { usePathname, useRouter } from 'expo-router';

/** Ordner ohne eigene Seite: Zurück springt von dort an die passende Stelle */
const NO_PAGE: Record<string, string> = {
  '/user': '/feed',
  '/challenge': '/feed',
  '/challenge/create': '/feed',
  '/before-after': '/feed',
  '/account/survey': '/account',
  '/friends': '/account/friends',
  '/legal': '/account',
  '/onboarding': '/onboarding/welcome',
  // Abzeichen (Daria, 10.11.2026): Nach der Anmeldung gibt es keinen Verlauf, „Später“ landete auf der leeren Seite `/badge`
  '/badge': '/feed',
  '/badges': '/me',
  // Sprechende Adressen (01.12.2026): `/feed/gruppen/<gruppe>` und `/me/gruppen/<gruppe>` haben keine Seite `…/gruppen`
  '/feed/gruppen': '/feed',
  '/me/gruppen': '/me',
};

/**
 * Aufbau der Seiten einer App: wohin „Zurück“ ohne Verlauf führt. KiezCoins hat den Feed als Start und Ordner ohne
 * eigene Seite. Der Kalender (Daria, 2026-12-29: „Unmatched Route“ unter /kalender/feed) hat flache Seiten mit `/` als
 * Start und gibt seinen Aufbau über `PageTreeProvider` hinein. Vorher führte „Zurück“ dort nach einem Neuladen auf
 * `/feed`, eine Seite, die es nur in KiezCoins gibt.
 */
export type PageTree = {
  /** Startseite der App: Ziel, wenn kein Ordner mehr darüber liegt */
  home: string;
  /** Feste übergeordnete Seite je Pfad, z. B. `/look` → `/konto` */
  parents?: Record<string, string>;
  /** Ordner ohne eigene Seite und wohin Zurück von dort springt */
  noPage?: Record<string, string>;
};

const KIEZCOINS: PageTree = { home: '/feed', noPage: NO_PAGE };
const PageTreeContext = createContext<PageTree>(KIEZCOINS);
export const PageTreeProvider = PageTreeContext.Provider;
export const usePageTree = () => useContext(PageTreeContext);

/** Übergeordnete Seite eines Pfads, z. B. `/account/look` → `/account` */
export function parentOf(pathname: string, tree: PageTree = KIEZCOINS): string {
  const fixed = tree.parents?.[pathname];
  if (fixed) return fixed;
  const parts = pathname.split('/').filter(Boolean);
  parts.pop();
  const parent = parts.length ? `/${parts.join('/')}` : tree.home;
  return tree.noPage?.[parent] ?? parent;
}

/**
 * Zurück, auch ohne Verlauf (Daria, 24.10.2026: Aus „Look“ kam man nach dem Wechsel nicht mehr heraus).
 * Ein Look-Wechsel, ein Neuladen oder ein direkter Link startet die App ohne Verlauf; `router.back()` tut dann nichts.
 * Ohne Verlauf ersetzt die Funktion die Seite durch die übergeordnete. So führt der Pfeil immer eine Ebene höher.
 */
export function useGoBack() {
  const router = useRouter();
  const pathname = usePathname();
  const tree = usePageTree();
  return useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace(parentOf(pathname, tree) as never);
  }, [router, pathname, tree]);
}
