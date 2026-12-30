// Welche Kalender-Seite eine Adresse ohne Sprache öffnet (Maria Arkadieff, 30.12.2026: kiezcoins.de/calendar führte
// auf „nicht vorhandene Seite“, „Sprache gleich Browsersprache“). Die Kalender-Seite gibt es auf Deutsch und Englisch.
// Regel wie in der App (deviceLanguage, packages/sprache/texts.ts): die Sprachen des Browsers der Reihe nach, die erste,
// die es gibt, gewinnt. Kann der Browser keine davon, gilt die Regel der Website: fehlt eine Fassung, kommt die englische.

export const KALENDER_SEITEN = { de: '/de/kalender-app', en: '/en/calendar-app' };

/** Sprachen aus dem Kopf Accept-Language, nach Gewicht q geordnet (gleiches Gewicht: Reihenfolge im Kopf) */
export function browserSprachen(kopf) {
  return String(kopf ?? '')
    .split(',')
    .map((teil, i) => {
      const [tag, ...params] = teil.trim().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      const gewicht = q ? Number(q.slice(2)) : 1;
      return { code: tag.trim().toLowerCase().split('-')[0], gewicht: Number.isFinite(gewicht) ? gewicht : 0, i };
    })
    .filter((s) => s.code && s.code !== '*' && s.gewicht > 0)
    .sort((a, b) => b.gewicht - a.gewicht || a.i - b.i)
    .map((s) => s.code);
}

/** Pfad der Kalender-Seite in der Sprache des Browsers */
export function kalenderSeite(kopf) {
  const code = browserSprachen(kopf).find((c) => c in KALENDER_SEITEN);
  return KALENDER_SEITEN[code ?? 'en'];
}
