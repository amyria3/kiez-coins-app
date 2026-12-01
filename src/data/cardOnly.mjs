// Angaben nur auf der Digitalen Visitenkarte (Daria, 2026-12-01, Migration 20261201000700_nur_visitenkarte). Reine
// Logik für App (src/data/showcase.ts) und Webseite (api/s.mjs), geprüft in tests/cardOnly.test.ts.
//
// Adresse, E-Mail, Telefon und jeder Link können auf „Nur auf Deiner Visitenkarte“ stehen. Die Datenbank gibt sie
// dann nur dem Team und, mit dem geheimen Schlüssel der Karte (`?k=`), über showcase_card_fields heraus.

/** Angaben, die einzeln nur auf der Karte stehen können (showcases.card_only); Links stehen in card_only_links */
export const CARD_ONLY_FIELDS = /** @type {const} */ (['address', 'email', 'phone']);

/** Schlüssel der Karte: 16 Zeichen 0–9 und a–f (Standardwert der Spalte showcases.card_key) */
export const CARD_KEY_PATTERN = /^[0-9a-f]{16}$/;

/**
 * Schlüssel aus einem Parameter der Adresse; alles andere gilt als kein Schlüssel
 * @param {unknown} value
 * @returns {string | undefined}
 */
export function cleanCardKey(value) {
  const key = String(Array.isArray(value) ? value[0] : (value ?? '')).trim().toLowerCase();
  return CARD_KEY_PATTERN.test(key) ? key : undefined;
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
 * Was die Schaufenster-Seite zeigt: ohne die Angaben, die nur auf der Karte stehen. Das Team bekommt alle Angaben
 * aus der Datenbank, sieht auf seiner Seite aber dasselbe wie alle anderen.
 * @template {{ address?: string; email?: string; phone?: string; coords?: unknown; links: string[]; cardOnly?: readonly string[]; cardOnlyLinks?: readonly string[] }} T
 * @param {T} s
 * @returns {T}
 */
export function pageFields(s) {
  const only = s.cardOnly ?? [];
  const onlyLinks = s.cardOnlyLinks ?? [];
  if (!only.length && !onlyLinks.length) return s;
  return {
    ...s,
    ...(only.includes('address') ? { address: undefined, coords: undefined } : {}),
    ...(only.includes('email') ? { email: undefined } : {}),
    ...(only.includes('phone') ? { phone: undefined } : {}),
    links: s.links.filter((l) => !onlyLinks.includes(l)),
  };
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
