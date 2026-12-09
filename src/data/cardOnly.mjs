// Angaben nur auf der Digitalen Visitenkarte (Daria, 2026-12-01, Migration 20261201000700_nur_visitenkarte). Reine
// Logik für App (src/data/showcase.ts) und Webseite (api/s.mjs), geprüft in tests/cardOnly.test.ts.
//
// Adresse, E-Mail, Telefon und jeder Link haben einen Schalter „Für alle sichtbar, auch im Web“. Ist er aus, gibt die
// Datenbank die Angabe nur Team und Follower:innen (Migration 20261201000800) und, mit dem geheimen Schlüssel der
// Karte (`?k=`), über showcase_card_fields auf der Visitenkarte heraus.

/** Angaben mit eigenem Schalter „Für alle sichtbar, auch im Web“ (aus: in showcases.card_only); Links in card_only_links */
export const CARD_ONLY_FIELDS = /** @type {const} */ (['address', 'email', 'phone']);

/** Schlüssel der Karte: 16 Zeichen 0–9 und a–f (Standardwert der Spalte showcases.card_key) */
export const CARD_KEY_PATTERN = /^[0-9a-f]{16}$/;
/** Privater Freigabeschlüssel (Migration 20261204000100): Der Link bleibt, die ersten 2 Stunden zeigt er alles (09.12.2026) */
export const CARD_SHARE_TOKEN_PATTERN = /^[0-9a-f]{64}$/;
/** Nur dieser zufällige Schlüssel ist noch eine private Freigabe; alte 16-stellige Schlüssel sagen nur „abgelaufen“. */
export const isCardShareToken = (value) => CARD_SHARE_TOKEN_PATTERN.test(String(value ?? '').trim().toLowerCase());

/**
 * Schlüssel aus einem Parameter der Adresse; alles andere gilt als kein Schlüssel
 * @param {unknown} value
 * @returns {string | undefined}
 */
export function cleanCardKey(value) {
  const key = String(Array.isArray(value) ? value[0] : (value ?? '')).trim().toLowerCase();
  return CARD_KEY_PATTERN.test(key) || CARD_SHARE_TOKEN_PATTERN.test(key) ? key : undefined;
}

/**
 * Hängt den Schlüssel als `k` an eine Adresse, vorhandene Parameter bleiben. Ohne gültigen Schlüssel unverändert.
 * @param {string} url
 * @param {string | undefined | null} key
 * @returns {string}
 */
export function withCardKey(url, key) {
  const k = cleanCardKey(key);
  if (!k) return url;
  return `${url}${url.includes('?') ? '&' : '?'}k=${k}`;
}

/**
 * Für das Speichern: welche Links nur auf der Karte stehen, aus den Feldern des Formulars (gleiche Reihenfolge wie
 * `links`). Leere Felder und doppelte Links zählen nicht.
 * @param {string[]} links
 * @param {boolean[]} cardOnly
 * @returns {string[]}
 */
export function cardOnlyLinkList(links, cardOnly) {
  const out = [];
  links.forEach((l, i) => {
    const url = l.trim();
    if (url && cardOnly[i] && !out.includes(url)) out.push(url);
  });
  return out;
}
