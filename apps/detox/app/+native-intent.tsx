/**
 * Universal Links kommen als https://app.kiezcoins.de/detox/… an. In der App gibt es den Pfad „/detox“ nicht, also
 * fällt er hier weg: /detox/vertrauen?t=… öffnet die Seite „Vertrauensperson“.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const url = new URL(path, 'https://app.kiezcoins.de');
    if (url.pathname === '/detox' || url.pathname.startsWith('/detox/')) return url.pathname.slice('/detox'.length) + url.search || '/';
  } catch {
    // Unlesbarer Pfad: so lassen
  }
  return path;
}
