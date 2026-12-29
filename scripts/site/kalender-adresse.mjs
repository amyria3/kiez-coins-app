// Adresse von KiezCoins Calendar im Browser, für alle Seiten der Website an einer Stelle (29.12.2026: Sie wechselt von
// /kalender auf /calendar, alte Adressen leiten weiter; dann nur hier ändern). Lokal zum Testen: KC_KALENDER=http://localhost:<port>/kalender
export const KALENDER_URL = (process.env.KC_KALENDER || 'https://app.kiezcoins.de/kalender').replace(/\/$/, '');

/** Link in den Kalender, auf der englischen Seite mit `?sprache=en` (n = 0 deutsch, 1 englisch) */
export const kalenderLink = (n, pfad = '/') => `${KALENDER_URL}${pfad}${n ? `${pfad.includes('?') ? '&' : '?'}sprache=en` : ''}`;
