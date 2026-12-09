// Eigene Digitale Visitenkarte für jede Person im Team (Daria, 2026-12-01, Migration 20261201000800). Reine Logik für
// App (src/data/teamCards.ts, DigitalCard.tsx, CardActions.tsx) und Webseite (api/s.mjs), geprüft in
// tests/teamCard.test.ts.
//
// Die Person bringt Name, Rolle, Foto, Mail, Telefon und eigene Links mit; Logo, Adresse, Öffnungszeiten, Services
// und die übrigen Links kommen vom Schaufenster. Adresse: kiezcoins.de/k/<schlüssel> (Daria, 02.12.2026, X1: Die Karte
// gehört der Person, nicht dem Schaufenster; alte Links /s/<kurzname>/<person>?k= leiten dorthin um).

import { isCardShareToken } from './cardOnly.mjs';

const SITE = 'https://kiezcoins.de';

/** Kurzname der Person: 2 bis 20 Zeichen, Kleinbuchstaben, Ziffern, Bindestrich (wie team_cards.slug) */
export const PERSON_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,19}$/;
/** Wörter, die unter /s/<kurzname>/ schon belegt sind oder es werden könnten; `x-…` hält die Datenbank für verlassene Karten frei */
export const RESERVED_PERSON_SLUGS = ['visitenkarte', 'kontakt', 'termine', 'karte', 'app', 'api'];
/** Höchstens so viele eigene Links (team_cards.links) */
export const PERSON_LINKS_MAX = 5;

/**
 * Gültiger Kurzname der Person?
 * @param {unknown} value
 */
export function isPersonSlug(value) {
  const s = String(value ?? '');
  return PERSON_SLUG_PATTERN.test(s) && !s.startsWith('x-') && !RESERVED_PERSON_SLUGS.includes(s);
}

/**
 * Vorschlag für den Kurznamen aus dem Namen: der Vorname, Umlaute ausgeschrieben, ohne Sonderzeichen. Ein Vorname
 * unter 2 Zeichen oder ein belegtes Wort nimmt den ganzen Namen.
 * @param {string} name
 * @returns {string}
 */
export function suggestPersonSlug(name) {
  const clean = (s) =>
    String(s ?? '')
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 20)
      .replace(/-+$/g, '');
  const first = clean(String(name ?? '').trim().split(/\s+/)[0]);
  if (isPersonSlug(first)) return first;
  const full = clean(name);
  return isPersonSlug(full) ? full : '';
}

/**
 * Adressen der Personenkarte: Ansicht, QR-Code und NFC (mit Herkunft „Karte“) und vCard. Die Karte ist nur über den
 * Link zur Digitalen Visitenkarte erreichbar (Maria, 09.12.2026, Entscheidungszweig Z1): kiezcoins.de/k/<schlüssel>
 * mit einem Schlüssel aus card_share_links (dauerhaft, die ersten 2 Stunden mit ausgeblendeten Angaben). Eine Adresse ohne Schlüssel gibt es nicht; ohne gültigen
 * Schlüssel `null`. 96 Zeichen mit „?via=karte“.
 * @param {{ cardKey?: string | null }} person
 * @returns {{ link: string, codeLink: string, vcf: string } | null}
 */
export function personCardLinks(person) {
  if (!isCardShareToken(person?.cardKey)) return null;
  const base = `${SITE}/k/${String(person.cardKey).trim().toLowerCase()}`;
  return { link: base, codeLink: `${base}?via=karte`, vcf: `${base}/kontakt.vcf` };
}

/**
 * Angaben der Karte: Mail und Telefon der Person, sonst die des Schaufensters; eigene Links zuerst, dann die des
 * Schaufensters, ohne Doppelte. Ohne Person bleibt alles, wie es ist.
 * @template {{ email?: string | null, phone?: string | null, links?: string[] | null }} S
 * @param {S} s
 * @param {{ email?: string | null, phone?: string | null, links?: string[] | null } | null | undefined} person
 * @returns {{ email: string, phone: string, links: string[] }}
 */
export function cardContact(s, person) {
  const pick = (a, b) => (String(a ?? '').trim() || String(b ?? '').trim());
  const own = (person?.links ?? []).map((l) => String(l).trim()).filter(Boolean);
  const shop = (s?.links ?? []).map((l) => String(l).trim()).filter(Boolean);
  return {
    email: pick(person?.email, s?.email),
    phone: pick(person?.phone, s?.phone),
    links: [...new Set([...own, ...shop])],
  };
}

/**
 * Vor- und Nachname für die vCard (N): das letzte Wort ist der Nachname
 * @param {string} name
 * @returns {{ given: string, family: string }}
 */
export function splitName(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return { given: words[0] ?? '', family: '' };
  return { given: words.slice(0, -1).join(' '), family: words[words.length - 1] };
}
