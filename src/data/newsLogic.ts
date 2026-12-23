/**
 * Neue Funktionen melden (Maria, 2026-12-23, Migration 20261223000200_neuigkeiten). Reine Logik, getestet in
 * tests/newsLogic.test.ts.
 */

/** Ist die installierte App-Version älter als die nötige? Versionen wie „1.0.2“; unbekannt zählt nicht als älter. */
export function olderThan(installed: string | null | undefined, needed: string | null | undefined): boolean {
  if (!installed || !needed) return false;
  const a = installed.split('.').map((n) => parseInt(n, 10));
  const b = needed.split('.').map((n) => parseInt(n, 10));
  if ([...a, ...b].some((n) => Number.isNaN(n))) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
}

/** Wie lange eine Neuigkeit nach der Freigabe in der App erscheint */
export const NEWS_DAYS = 14;

/** Neuigkeit noch frisch genug für die App? */
export function newsFresh(publishedAt: string, now = Date.now()): boolean {
  const at = Date.parse(publishedAt);
  return !Number.isNaN(at) && now - at < NEWS_DAYS * 24 * 60 * 60 * 1000;
}
