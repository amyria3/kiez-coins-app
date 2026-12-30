// kiezcoins.de/calendar und /kalender (ohne Sprache) führen zur Kalender-Seite in der Sprache des Browsers
// (Maria Arkadieff, 30.12.2026). Regel in _kalender-sprache.mjs. Gespeichert wird nichts.
import { kalenderSeite } from './_kalender-sprache.mjs';

export function GET(request) {
  return new Response(null, {
    status: 302,
    headers: {
      location: kalenderSeite(request.headers.get('accept-language')),
      // Antwort hängt an der Sprache des Browsers, darf also nicht für alle gleich zwischengespeichert werden
      'cache-control': 'private, no-store',
      vary: 'Accept-Language',
    },
  });
}
